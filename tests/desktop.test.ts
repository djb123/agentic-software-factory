import { digest, entry, resources } from "../src/desktop/resources.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoveryOwner } from "../src/control-room/discovery.js";
import type { Command, Intent } from "../src/control-room/protocol.js";
import { desktopSimulation } from "../src/discovery/policy.js";
import { scenario } from "../src/cli/fixtures.js";
import { openInteraction } from "../src/cli/controller.js";

function simulation() {
  const owner = discoveryOwner(desktopSimulation);
  let at = 0;
  function command(action: Intent): Command {
    const { version, current } = owner.state(at);
    return {
      requestId: owner.nextNumber()!,
      expectedVersion: version,
      sessionId: current?.sessionId ?? null,
      expectedRevision: current?.revision ?? null,
      action,
    };
  }
  return {
    owner,
    command,
    advance: (ms: number) => {
      at += ms;
    },
    read: () => owner.state(at),
    send: (action: Intent) => owner.execute(command(action), at),
  };
}
const start = { type: "start-demo", fixtureId: "idea" } as const;
describe("desktop simulation", () => {
  it("keeps both time checks monotone across idle and wake, with timed defaults", () => {
    const sim = simulation();
    sim.send(start);
    const original = sim.read().current;
    for (const duration of [300001, 3600001, 300001]) {
      sim.advance(duration);
      expect(sim.read().current).toEqual(original);
      expect(
        sim.send({ type: "discuss", questionId: "a-access" }).detail?.kind,
      ).toBe("discussion");
    }
    const core = openInteraction(
      scenario("42@r1"),
      undefined,
      desktopSimulation,
    );
    expect(
      core.perform({
        expectedRevision: 0,
        elapsedMs: 4200003,
        action: { type: "review" },
      }).preview,
    ).toBeTruthy();
    expect(core.read(1).blockers[0]?.code).toBe("invalid-time");
    expect(
      openInteraction(scenario("idea")).read(300001).blockers[0]?.code,
    ).toBe("time-limit");
    expect(() => discoveryOwner("desktop" as never)).toThrow();
  });
  it("never repeats lost or evicted commands, including unchanged revisions and obsolete sessions", () => {
    const { command, send, read, owner } = simulation();
    const first = command(start);
    for (const requestId of ["0", "01", "9007199254740992", "1e1", "-1"])
      expect(owner.execute({ ...first, requestId }, 0).code).toBe(
        "invalid-number",
      );
    expect(owner.execute({ ...first, requestId: "2" }, 0).code).toBe("gap");
    owner.execute(first, 0);
    const discuss = command({ type: "discuss", questionId: "a-access" });
    owner.execute(discuss, 0);
    const before = read();
    expect(owner.execute(discuss, 0)).toEqual({
      status: 200,
      accepted: false,
      receipt: before.receipts.at(-1),
    });
    expect(
      owner.execute({ ...discuss, action: { type: "review" } }, 0).code,
    ).toBe("request-conflict");
    expect(read()).toEqual(before);
    const stale = { ...command({ type: "cancel" }), expectedRevision: 100 };
    expect(owner.execute(stale, 0).receipt?.code).toBe("stale-revision");
    send({ type: "cancel" });
    expect(
      owner.execute({ ...discuss, requestId: owner.nextNumber()! }, 0).receipt
        ?.code,
    ).toBe("obsolete-session");
    for (let i = 0; i < 130; i++) {
      expect(send(start).accepted).toBe(true);
      expect(send({ type: "cancel" }).accepted).toBe(true);
    }
    const after = read();
    expect(after.receipts).toHaveLength(256);
    expect(after.activity).toHaveLength(32);
    for (const old of [first, discuss, stale])
      expect(owner.execute(old, 0).code).toBe("too-old");
    expect(read()).toEqual(after);
    expect(owner.nextNumber()).toBe("266");
  });
  it("preserves eight proposal attempts and allows a fresh review after cancellation", () => {
    const { send } = simulation();
    send(start);
    for (let i = 0; i < 8; i++)
      expect(send({ type: "draft" }).accepted).toBe(true);
    expect(send({ type: "draft" }).receipt?.code).toBe("attempt-limit");
    expect(send({ type: "cancel" }).accepted).toBe(true);
    send({ type: "start-demo", fixtureId: "42@r1" });
    expect(send({ type: "review" }).detail?.kind).toBe("review");
  });
});

it("only serves exact verified resources and the hashed bootstrap", async () => {
  const root = mkdtempSync(".cache/resources-");
  try {
    const script = "void 0";
    const html = `<meta content="script-src 'sha256-${digest(script)}'"><script>${script}</script>`;
    writeFileSync(join(root, "index.html"), html);
    const assets = resources(root, { "index.html": digest(html) });
    const page = assets.respond({ url: entry, method: "GET" });
    expect(await page.text()).toBe(html);
    expect(page.headers.get("content-security-policy")).toContain(
      "'sha256-" + digest(script) + "'",
    );
    expect(assets.respond({ url: entry, method: "POST" }).status).toBe(403);
    for (const path of [
      "",
      "index.html?x",
      "index.html#x",
      "../index.html",
      "%2findex.html",
      "index%5chtml",
      "_app/version.json",
      "main.cjs",
      "preload.cjs",
    ])
      expect(
        assets.respond({ url: "factory://app/" + path, method: "GET" }).status,
      ).toBe(403);
    expect(() => resources(root, { "index.html": "wrong" })).toThrow();
    expect(() => resources(root, { "../index.html": "wrong" })).toThrow();
    for (const invalid of [
      html + "<SCRIPT>void 0</SCRIPT>",
      html + '<ScRiPt src="extra.js"></sCrIpT>',
      html.replace("<script>", "<SCRIPT>"),
      html.replace("</script>", "</sCrIpT>"),
      html.replace(script, "void 1"),
    ]) {
      // Supply a matching manifest so only bootstrap validation can reject it.
      writeFileSync(join(root, "index.html"), invalid);
      expect(() =>
        resources(root, { "index.html": digest(invalid) }),
      ).toThrow();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

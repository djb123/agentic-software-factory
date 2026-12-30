/* global window, document */
import console from "node:console";
import { _electron as electron } from "playwright-core";
import { resolve, join } from "node:path";
import process from "node:process";
import assert from "node:assert/strict";
const name = "Factory Control Room";
const dir = resolve(
  "artifacts",
  name + "-" + process.platform + "-" + process.arch,
);
const executablePath = join(
  dir,
  process.platform === "darwin"
    ? name + ".app/Contents/MacOS/" + name
    : process.platform === "win32"
      ? name + ".exe"
      : name,
);
const launch = () =>
  electron.launch({
    executablePath,
    chromiumSandbox: true,
    cwd: dir,
    timeout: 15000,
  });
// A forced main-process exit must leave the next launch empty. Only kill
// the child launched by this test, with a disposable synthetic sample.
const interrupted = await launch();
try {
  const first = await interrupted.firstWindow({ timeout: 10000 });
  await first
    .getByRole("button", { name: "Open Discovery" })
    .click({ timeout: 5000 });
  await first
    .getByRole("button", { name: /Sample idea/u })
    .click({ timeout: 5000 });
  await first
    .getByRole("radio", { name: /Owners only/u })
    .waitFor({ timeout: 5000 });
  const exited = interrupted.waitForEvent("close", { timeout: 5000 });
  interrupted.process().kill("SIGKILL");
  await exited;
} finally {
  await interrupted.evaluate(({ app }) => app.exit(0)).catch(() => {});
}
const app = await launch();
try {
  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(5000);
  console.log(
    await app.evaluate(() => [
      process.versions.electron,
      process.versions.chrome,
      process.versions.node,
    ]),
  );
  const button = (name) => page.getByRole("button", { name });
  const radio = (name) => page.getByRole("radio", { name });
  const answer = page.locator("#custom-answer");
  const power = (event) =>
    app.evaluate(({ powerMonitor }, name) => {
      powerMonitor.emit(name);
    }, event);
  await button("Open Discovery").waitFor();
  await app.evaluate(({ app, BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.hide();
    app.emit("activate");
  });
  await button("Open Discovery").click();
  assert.equal(page.url(), "factory://app/index.html");
  assert.deepEqual(
    await page.evaluate(() => [
      typeof require,
      typeof process,
      window.open("https://invalid.invalid") === null,
    ]),
    ["undefined", "undefined", true],
  );
  assert.deepEqual(
    await page.evaluate(() => Object.keys(window.factory).sort()),
    [
      "answer",
      "cancel",
      "defer",
      "discuss",
      "draft",
      "refresh",
      "review",
      "revisit",
      "start",
      "state",
    ],
  );
  assert.equal(
    await app.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
          .sandbox,
    ),
    true,
  );
  assert.equal(
    await app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
    ),
    1,
  );
  await page.evaluate(() => {
    window.violations = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      window.violations.push(e.effectiveDirective),
    );
    const frame = document.createElement("iframe");
    frame.src = "factory://app/index.html";
    document.body.append(frame);
  });
  assert.deepEqual(
    await page.evaluate(async () =>
      Promise.all(
        [
          "file:///missing",
          "https://invalid.invalid",
          "factory://app/index.html?x",
        ].map((url) =>
          window.fetch(url).then(
            () => false,
            () => true,
          ),
        ),
      ),
    ),
    [true, true, true],
  );
  await page.waitForFunction(
    () =>
      window.violations.includes("frame-src") &&
      window.violations.includes("connect-src"),
  );
  assert.equal(
    await page.evaluate(() => window.Notification.requestPermission()),
    "denied",
  );
  assert.equal(
    await app.evaluate(async ({ BrowserWindow, app }) => {
      const foreign = new BrowserWindow({
        show: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: app.getAppPath() + "/preload.cjs",
        },
      });
      try {
        await foreign.loadURL("data:text/html,foreign");
        return await foreign.webContents.executeJavaScript(
          "window.factory.state()",
        );
      } finally {
        foreign.destroy();
      }
    }),
    null,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].focus(),
  );
  await button(/Sample idea/u).waitFor();
  assert.equal(
    await page.evaluate(async () => {
      const input = {
        number: "1",
        expectedVersion: 0,
        expectedRevision: null,
        sessionId: null,
        args: { fixtureId: "idea" },
      };
      for (const value of [
        { ...input, sessionId: NaN, expectedRevision: Infinity },
        { ...input, policy: "desktop" },
        { ...input, args: { fixtureId: "bad" } },
        { ...input, args: { fixtureId: "x".repeat(40000) } },
        { ...input, args: { type: "review" } },
        { ...input, number: "01" },
      ]) {
        if ((await window.factory.start(value))?.receipt) return false;
      }
      return (await window.factory.state()).nextNumber === "1";
    }),
    true,
  );
  await button(/Sample idea/u).click();
  await radio(/Owners only/u).check();
  await button("Discuss").click();
  await page.locator("#discussion-heading").waitFor();
  await button(/Confirm answer/u).click();
  await radio(/Summary fields/u).check();
  await button(/Confirm answer/u).click();
  await answer.fill("Header only");
  await answer.evaluate((el) => {
    el.focus();
    el.setSelectionRange(6, 6);
  });
  await power("suspend");
  await answer.waitFor({ state: "detached" });
  await power("lock-screen");
  await power("resume");
  assert.equal(await page.evaluate(() => window.factory.state()), null);
  // Even a well-formed command cannot run while locked.
  assert.equal(
    await page.evaluate(() =>
      window.factory.start({
        number: "5",
        expectedVersion: 0,
        expectedRevision: null,
        sessionId: null,
        args: { fixtureId: "42" },
      }),
    ),
    null,
  );
  await power("unlock-screen");
  await page.waitForFunction(
    () => document.activeElement?.id === "custom-answer",
  );
  // Force a second hide while a successful read is still in flight.
  assert.equal(
    await page.evaluate(async () => {
      window.dispatchEvent(new window.Event("factory-ready"));
      const outstanding = window.factory.state();
      window.dispatchEvent(new window.Event("blur"));
      return !!(await outstanding)?.current;
    }),
    true,
  );
  await answer.waitFor({ state: "detached" });
  // Exhaust the rolling read budget and require an explicit successful retry.
  await page.evaluate(async () => {
    for (let i = 0; i < 65; i++) if (!(await window.factory.state())) break;
    window.dispatchEvent(new window.Event("factory-ready"));
  });
  await button("Check again").waitFor();
  assert.equal(await answer.count(), 0);
  await page.waitForTimeout(1050);
  await button("Check again").click();
  await page.waitForFunction(
    () => document.activeElement?.id === "custom-answer",
  );
  await page.keyboard.type(" row");
  assert.equal(await answer.inputValue(), "Header row only");
  await button(/Confirm answer/u).click();
  await button(/^Defer$/u).click();
  await button(/Prepare incomplete draft/u).click();
  await button(/Inspect incomplete draft/u).click();
  await page
    .getByRole("heading", { name: "Incomplete draft", exact: true })
    .waitFor();
  await button("Back to decisions").click();
  await button("Review File name").click();
  await button("Revisit decision").click();
  await answer.fill("x\u202e<a href='x'>");
  await button(/Confirm answer/u).click();
  await button(/Prepare specification/u).click();
  await button(/Review specification/u).click();
  await page
    .locator("summary")
    .filter({ hasText: "View exact specification" })
    .click();
  const exact = page.locator("pre");
  await exact.waitFor();
  assert.equal(await exact.locator("a,script,button").count(), 0);
  assert.match(await exact.innerText(), /href/u);
  await button(/^Export access/u).click();
  await page.getByText(/Reopening clears/u).waitFor();
  await button("Revisit decision").click();
  await radio(/All project members/u).check();
  await button(/Confirm answer/u).click();
  await button(/^Included fields.*Refresh question/u).click();
  await radio(/Totals only/u).waitFor();
  await button("Cancel sample").click();
  await button("Keep working").click();
  await radio(/Totals only/u).waitFor();
  await button("Cancel sample").click();
  await button("Discard sample").click();
  await button(/42@r1/u).click();
  await page.getByRole("heading", { name: "No questions needed" }).waitFor();
  await button(/Review specification/u).click();
  await page
    .getByRole("heading", { name: "Review specification", exact: true })
    .waitFor();
  await power("suspend");
  await page
    .getByRole("heading", { name: "Review specification", exact: true })
    .waitFor({ state: "detached" });
  await power("resume");
  await page.getByText(/Review closed while you were away/u).waitFor();
  // Ignore the first reply. Retry the same number, then let it age out.
  await page.waitForTimeout(1050);
  const replay = await page.evaluate(async () => {
    const api = window.factory;
    const initial = await api.state();
    const input = {
      number: initial.nextNumber,
      expectedVersion: initial.version,
      sessionId: initial.current.sessionId,
      expectedRevision: initial.current.revision,
      args: {},
    };
    await api.review(input);
    const retained = await api.review(input);
    const conflict = await api.cancel(input);
    const gap = await api.review({
      ...input,
      number: String(Number(input.number) + 2),
    });
    for (let i = 1; i <= 257; i++) {
      if (i % 45 === 0)
        await new Promise((resolve) => window.setTimeout(resolve, 1050));
      const result = await api.review({
        ...input,
        number: String(Number(input.number) + i),
      });
      if (!result?.receipt)
        throw Error(
          "Missing review receipt " +
            i +
            " " +
            result?.code +
            " focus=" +
            document.hasFocus(),
        );
    }
    const evicted = await api.review(input);
    const final = await api.state();
    return [
      retained.receipt.outcome,
      !!retained.detail,
      conflict.code,
      gap.code,
      evicted.code,
      final.version === initial.version,
      final.receipts.length,
      final.activity.length <= 32,
    ];
  });
  assert.deepEqual(replay, [
    "accepted",
    false,
    "request-conflict",
    "gap",
    "too-old",
    true,
    256,
    true,
  ]);
  // Exercise real menu and window handlers. Only native prompt answers are scripted.
  const reload = (discard) =>
    app.evaluate(({ Menu, dialog }, answer) => {
      dialog.showMessageBoxSync = () => answer;
      Menu.getApplicationMenu().items[0].submenu.items[0].click();
    }, discard);
  await reload(0);
  await button("Review specification").waitFor();
  // Deliver the previous document's generation to the new isolated preload.
  // Keep the current frame, URL and transition valid to isolate this check.
  await app.evaluate(({ BrowserWindow, powerMonitor }) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents;
    const frame = wc.mainFrame;
    const original = frame.send;
    let previous;
    frame.send = function (channel, token, ...rest) {
      if (channel === "factory:access") previous = token;
      return original.call(this, channel, token, ...rest);
    };
    powerMonitor.emit("resume");
    frame.send = original;
    if (!previous) throw Error("Missing previous generation");
    wc.prependOnceListener("dom-ready", () => {
      const next = wc.mainFrame;
      const send = next.send;
      next.send = function (channel, token, ...rest) {
        if (channel === "factory:access") {
          next.send = send;
          return send.call(this, channel, previous, ...rest);
        }
        return send.call(this, channel, token, ...rest);
      };
    });
  });
  await Promise.all([page.waitForEvent("load"), reload(1)]);
  await page.waitForFunction(() => document.hasFocus() && !!window.factory);
  await page.evaluate(() =>
    window.dispatchEvent(new window.Event("factory-ready")),
  );
  await button("Check again").waitFor();
  assert.equal(await page.evaluate(() => window.factory.state()), null);
  await reload(1);
  await button("Open Discovery").waitFor();
  assert.equal(
    await page.evaluate(async () => (await window.factory.state()).nextNumber),
    "1",
  );
  await button("Open Discovery").click();
  await button(/Sample idea/u).click();
  await radio(/Owners only/u).waitFor();
  await app.evaluate(({ BrowserWindow, dialog }) => {
    dialog.showMessageBoxSync = () => 0;
    BrowserWindow.getAllWindows()[0].close();
  });
  await radio(/Owners only/u).waitFor();
  // The original Playwright page target dies with the renderer. Inspect
  // the replacement through its live WebContents after the new preload binds.
  assert.equal(
    await app.evaluate(async ({ BrowserWindow, dialog }) => {
      dialog.showMessageBoxSync = () => 1;
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      const loaded = new Promise((resolve) =>
        wc.once("did-finish-load", () => resolve(true)),
      );
      wc.forcefullyCrashRenderer();
      await loaded;
      return wc.executeJavaScript(`(async()=>{
      for(let i=0;i<50;i++){
        const state=await window.factory?.state();
        if(state && document.body.innerText.includes("Open Discovery"))return state.current===null && state.nextNumber==="1";
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      return false;
    })()`);
    }),
    true,
  );
  assert.equal(
    await app.evaluate(async ({ BrowserWindow }) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      const denied = new Promise((resolve) =>
        wc.once("will-frame-navigate", (event) =>
          resolve(event.defaultPrevented),
        ),
      );
      await wc.executeJavaScript(
        "window.location.href='https://invalid.invalid'",
      );
      return (await denied) && wc.getURL() === "factory://app/index.html";
    }),
    true,
  );
  const closed = app.waitForEvent("close", { timeout: 5000 });
  await app
    .evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].close();
    })
    .catch(() => {});
  await closed;
  console.log(
    "Packaged walkthrough, isolation, replay, reload and crash recovery passed",
  );
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
}

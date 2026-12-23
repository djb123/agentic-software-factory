import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import type { Page } from "playwright-core";
import { root, start } from "./fixtures/control-room-launch.ts";

async function submitCode(page: Page, code: string) {
  try {
    await page.getByLabel("Pairing code", { exact: true }).fill(code);
  } catch {
    throw new Error("Could not enter the synthetic terminal pairing code");
  }
  await page.getByRole("button", { name: "Pair this browser" }).click();
}

async function pair(page: Page, code: string) {
  await submitCode(page, code);
  await page.getByText("No sample running.").waitFor();
}

async function waitForHeadingFocus(page: Page, name: string) {
  await page.waitForFunction(
    (text) =>
      document.activeElement?.tagName === "H1" &&
      document.activeElement.textContent?.trim() === text,
    name,
  );
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((away) => {
    if (away) {
      window.dispatchEvent(new Event("blur"));
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "hidden",
      });
    } else {
      Reflect.deleteProperty(document, "visibilityState");
    }
    document.dispatchEvent(new Event("visibilitychange"));
    if (!away) window.dispatchEvent(new Event("focus"));
  }, hidden);
}

void test(
  "production browser shell, local resource policy, focus and pairing recovery",
  { timeout: 40_000 },
  async () => {
    const launch = start();
    const screenshots = new URL(".cache/control-room-evidence/", root);
    await mkdir(screenshots, { recursive: true });
    const browser = await chromium
      .launch({
        env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "C" },
      })
      .catch(async (error: unknown) => {
        launch.child.stdin.end();
        await launch.closed;
        throw error;
      });
    try {
      const origin = await launch.address();
      const context = await browser.newContext({
        viewport: { width: 320, height: 720 },
        reducedMotion: "reduce",
      });
      context.setDefaultTimeout(7000);
      const requests: string[] = [];
      const errors: string[] = [];
      context.on("request", (request) =>
        requests.push(new URL(request.url()).origin),
      );
      await context.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) =>
          console.error(
            event.violatedDirective,
            (event.target as Element | null)?.nodeName,
            event.lineNumber,
            event.sourceFile,
          ),
        );
      });
      const page = await context.newPage();
      await page.clock.install();
      page.on("pageerror", () => errors.push("pageerror"));
      page.on("console", (message) => {
        if (
          message.type() === "error" &&
          !message.text().startsWith("Failed to load resource")
        )
          errors.push(
            message.text().replace(/\b[A-Za-z0-9_-]{30,}\b/gu, "[redacted]"),
          );
      });

      await page.goto(origin);
      await page.getByRole("button", { name: "Pair this browser" }).waitFor();
      await page.keyboard.press("Tab");
      assert.equal(
        await page.locator(":focus").textContent(),
        "Skip to content",
      );
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(":focus").getAttribute("id"), "main");
      const input = page.getByLabel("Pairing code", { exact: true });
      await page.keyboard.press("Tab");
      assert.ok(await input.evaluate((el) => el === document.activeElement));
      assert.equal(await input.getAttribute("type"), "password");
      await input.fill("example");
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").textContent(), "Show code");
      await page.keyboard.press("Space");
      assert.equal(await input.getAttribute("type"), "text");
      await page.keyboard.press("Space");
      assert.equal(await input.getAttribute("type"), "password");
      await page.keyboard.press("Tab");
      assert.equal(
        await page.locator(":focus").textContent(),
        "Pair this browser",
      );
      let sends = 0;
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/v1/pair") sends++;
      });
      await input.focus();
      const blocked = await input.evaluate(
        (el) =>
          !el.dispatchEvent(
            new InputEvent("beforeinput", {
              inputType: "insertFromPaste",
              data: "a".repeat(16) + "\n" + "b".repeat(16),
              cancelable: true,
              bubbles: true,
            }),
          ),
      );
      assert.ok(blocked);
      await page
        .getByRole("status")
        .filter({ hasText: /Paste only the code/u })
        .waitFor();
      await input.fill("a".repeat(32) + "!");
      await page.keyboard.press("Enter");
      await page
        .getByRole("status")
        .filter({ hasText: /Enter 32 hexadecimal/u })
        .waitFor();
      assert.equal(sends, 0);
      assert.ok((await input.inputValue()) === "");
      await page.reload();
      await input.waitFor();
      assert.equal(await page.getByText("Local readiness").count(), 0);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= 320),
        true,
      );
      await page.screenshot({
        caret: "initial",
        path: fileURLToPath(new URL("pairing.png", screenshots)),
      });

      await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
      const primary = page.getByRole("button", { name: "Pair this browser" });
      await primary.focus();
      const styles = await primary.evaluate((element) => {
        const button = getComputedStyle(element);
        const system = document.createElement("button");
        document.body.append(system);
        const native = getComputedStyle(system);
        const colors = {
          actual: [button.color, button.backgroundColor, button.borderTopColor],
          expected: [native.color, native.backgroundColor, native.color],
        };
        system.remove();
        return colors;
      });
      assert.deepEqual(styles.actual, styles.expected);
      await page.emulateMedia({ forcedColors: "none", colorScheme: null });

      await input.fill("0".repeat(32));
      await page.getByRole("button", { name: "Show code" }).click();
      assert.equal(sends, 0);
      await input.press("Enter");
      await page
        .getByRole("status")
        .filter({ hasText: "That code didn’t work." })
        .waitFor();
      await page.waitForFunction(
        () => document.activeElement?.id === "pair-code",
      );

      assert.equal(sends, 1);
      assert.equal(await input.getAttribute("type"), "password");
      assert.ok((await input.inputValue()) === "");
      let stateReads = 0;
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/v1/state") stateReads++;
      });
      await page.route(
        "**/api/v1/pair",
        async (route) => {
          assert.ok(await page.locator('button[type="submit"]').isDisabled());
          await page
            .locator("form")
            .evaluate((form) => (form as HTMLFormElement).requestSubmit());
          const response = await route.fetch();
          await setHidden(page, true);
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      await submitCode(
        page,
        (await launch.code()).replaceAll("-", "").toUpperCase(),
      );
      const inactive = page.getByText(
        "Private details are hidden while this page is inactive.",
      );
      await inactive.waitFor();
      assert.equal(sends, 2);
      assert.equal(stateReads, 0);
      assert.equal(await page.getByText("Browser paired.").count(), 0);
      const shellNav = page.getByRole("navigation", { name: "Control Room" });
      assert.equal(await shellNav.isVisible(), true);
      assert.equal(await page.getByText("No sample running.").count(), 0);
      await setHidden(page, false);
      await page.getByText("No sample running.").waitFor();
      await waitForHeadingFocus(page, "Control Room");

      await page.getByText("Browser paired.", { exact: true }).waitFor();
      const discovery = shellNav.getByRole("button", { name: "Discovery" });
      await discovery.click();
      const discoveryHeading = await page
        .getByRole("heading", { name: "Discovery", exact: true })
        .elementHandle();
      await discovery.focus();
      await setHidden(page, true);
      await inactive.waitFor();
      assert.equal(
        await discoveryHeading.evaluate((node) => node.isConnected),
        true,
      );
      assert.equal(await discovery.getAttribute("aria-current"), "page");
      assert.equal(
        await discovery.evaluate((node) => node === document.activeElement),
        true,
      );
      assert.equal(await page.getByText("Local examples").count(), 0);
      assert.equal(
        await page.getByText("Browser paired.", { exact: true }).count(),
        0,
      );
      await page.clock.fastForward(120_001);
      await setHidden(page, false);
      await page.getByText("Local examples").waitFor();
      assert.equal(
        await discovery.evaluate((node) => node === document.activeElement),
        true,
      );
      await page.getByRole("button", { name: "Setup & readiness" }).click();
      await waitForHeadingFocus(page, "Setup & readiness");
      const credentials = page
        .locator("dl > div > dt")
        .filter({ hasText: "Credentials" });
      assert.equal(await credentials.count(), 1);
      assert.equal(await credentials.getAttribute("role"), null);
      assert.equal(
        await page
          .locator("dl > div > dt + dd")
          .filter({ hasText: "Unchecked" })
          .isVisible(),
        true,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= 320),
        true,
      );
      await page.setViewportSize({ width: 1160, height: 850 });
      await page.screenshot({
        caret: "initial",
        path: fileURLToPath(new URL("readiness.png", screenshots)),
      });

      await context.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page
        .getByText("Private details are hidden.", { exact: false })
        .waitFor();
      assert.equal(await page.getByText("Local readiness").count(), 0);
      assert.equal(
        await page
          .getByRole("heading", { name: "Pair the Control Room" })
          .count(),
        0,
      );
      const retry = page.getByRole("button", { name: "Check again" });
      const failedRetry = page.waitForEvent(
        "requestfailed",
        (request) => new URL(request.url()).pathname === "/api/v1/state",
      );
      await retry.press("Enter");
      await failedRetry;
      await page
        .getByText("Private details are hidden.", { exact: false })
        .waitFor();
      assert.equal(
        await retry.evaluate((node) => node === document.activeElement),
        true,
      );

      await context.setOffline(false);
      await retry.press("Enter");
      await page.getByText("Local readiness").waitFor();
      await waitForHeadingFocus(page, "Setup & readiness");

      await context.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await retry.waitFor();
      await context.setOffline(false);
      let finishRetry: (() => void) | undefined;
      const pendingRetry = new Promise<void>((resolve) => {
        finishRetry = resolve;
      });
      await page.route(
        "**/api/v1/state",
        async (route) => {
          await pendingRetry;
          await route.continue();
        },
        { times: 1 },
      );
      try {
        const request = page.waitForRequest(
          (read) => new URL(read.url()).pathname === "/api/v1/state",
        );
        await retry.press("Enter");
        await request;
        assert.equal(await retry.getAttribute("aria-disabled"), "true");
        assert.equal(
          await retry.evaluate((node) => node === document.activeElement),
          true,
        );
        await discovery.press("Enter");
        await waitForHeadingFocus(page, "Discovery");
        assert.equal(await page.getByText("Local examples").count(), 0);
        const activity = shellNav.getByRole("button", { name: "Activity" });
        await activity.focus();
      } finally {
        finishRetry?.();
      }
      await page.getByText("Local examples").waitFor();
      assert.equal(await page.locator(":focus").textContent(), "Activity");
      await shellNav
        .getByRole("button", { name: "Setup & readiness" })
        .press("Enter");
      await page.getByText("Local readiness").waitFor();

      // Delay a previously authorized read, revoke in the terminal, then allow
      // a new read to reject the old document before releasing the earlier reply.
      let received: (() => void) | undefined;
      let release: (() => void) | undefined;
      const authorizedResponse = new Promise<void>((resolve) => {
        received = resolve;
      });
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        "**/api/v1/state",
        async (route) => {
          const response = await route.fetch();
          received?.();
          await hold;
          await route.fulfill({ response }).catch(() => {});
        },
        { times: 1 },
      );
      const lifecycle = await page.getByRole("status").elementHandle();
      try {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await authorizedResponse;
        assert.equal(await page.getByText("Local readiness").count(), 0);
        launch.child.stdin.write("pair\n");
        await launch.code(1);
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page
          .getByText("The launcher no longer accepts this pairing.", {
            exact: false,
          })
          .waitFor();
      } finally {
        release?.();
      }
      await page
        .getByRole("heading", { name: "Pair the Control Room" })
        .waitFor();
      assert.equal(await page.getByText("Local readiness").count(), 0);
      assert.ok(
        await lifecycle.evaluate(
          (node) =>
            node.isConnected && node.textContent?.includes("no longer accepts"),
        ),
      );
      assert.equal(await shellNav.count(), 0);
      await waitForHeadingFocus(page, "Pair the Control Room");

      const replacement = await context.newPage();
      await replacement.goto(origin);
      await pair(replacement, await launch.code(1));
      await replacement.reload();
      await replacement
        .getByRole("heading", { name: "Pair the Control Room" })
        .waitFor();
      assert.equal(await replacement.getByText("Local readiness").count(), 0);
      const back = await context.newPage();
      await back.goto(origin);
      launch.child.stdin.write("pair\n");
      await pair(back, await launch.code(2));
      await back.goto("about:blank");
      await back.goBack();
      await back
        .getByRole("heading", { name: "Pair the Control Room" })
        .waitFor();
      assert.equal(await back.getByText("Local readiness").count(), 0);

      launch.child.stdin.write("pair\n");
      await pair(back, await launch.code(3));
      await setHidden(back, true);
      await back.clock.fastForward(120_000);
      await replacement.bringToFront();
      launch.child.stdin.write("pair\n");
      await pair(replacement, await launch.code(4));
      await context.setOffline(true);
      await back.bringToFront();
      await setHidden(back, false);
      await back
        .getByText("Private details are hidden.", { exact: false })
        .waitFor();
      await back.clock.fastForward(480_001);
      await back
        .getByText("This browser’s pairing expired.", { exact: true })
        .waitFor();
      await context.setOffline(false);
      assert.equal((await fetch(origin)).status, 200);
      launch.child.stdin.write("pair\n");
      await pair(back, await launch.code(5));
      const session = back.getByRole("region", { name: "Session deadlines" });
      const live = back.getByRole("status");
      assert.equal(await live.getAttribute("aria-atomic"), "true");
      assert.equal(await live.getAttribute("aria-live"), "polite");
      assert.match(await session.innerText(), /Idle ends first/u);
      assert.doesNotMatch(await session.innerText(), /Sample/u);
      const nav = back.getByRole("button", { name: "Discovery" });
      await nav.focus();
      await back.clock.fastForward(481_000);
      assert.match(await live.innerText(), /2 minutes or less/u);
      assert.equal(
        await nav.evaluate((el) => el === document.activeElement),
        true,
      );
      await nav.press("Enter");
      await waitForHeadingFocus(back, "Discovery");
      await setHidden(back, true);
      assert.equal(await session.count(), 0);
      await setHidden(back, false);
      await session.waitFor();
      assert.match(await session.innerText(), /2 minutes or less/u);
      assert.equal(await live.innerText(), "");
      await back.clock.fastForward(90_000);
      assert.match(await live.innerText(), /30 seconds or less/u);
      await waitForHeadingFocus(back, "Discovery");
      await back.clock.fastForward(30_000);
      await waitForHeadingFocus(back, "Pair the Control Room");
      assert.equal(await session.count(), 0);
      await back.reload();
      launch.child.stdin.write("pair\n");
      // Simulate the last minutes of a launch without waiting an hour.
      let reads = 0;
      await back.route("**/api/v1/state", async (route) => {
        const response = await route.fetch();
        const state = await response.json();
        reads++;
        const left = reads === 1 ? 150_000 : 25_000;
        await route.fulfill({
          response,
          json: {
            ...state,
            timing: {
              ...state.timing,
              idleRemainingMs: left,
              absoluteRemainingMs: left,
            },
          },
        });
      });
      await pair(back, await launch.code(6));
      assert.match(
        await session.innerText(),
        /Launch limit and Idle end together/u,
      );
      await setHidden(back, true);
      await back.clock.fastForward(125_000);
      assert.equal(reads, 1);
      assert.equal(await live.innerText(), "");
      await setHidden(back, false);
      await session.waitFor();
      assert.match(await live.innerText(), /30 seconds or less/u);
      assert.doesNotMatch(await live.innerText(), /2 minutes/u);
      await back.clock.fastForward(26_000);
      await live.filter({ hasText: "60-minute launch limit" }).waitFor();
      assert.equal(await session.count(), 0);
      await back.unroute("**/api/v1/state");
      launch.child.stdin.write("pair\n");
      let redemptions = 0;
      await back.route("**/api/v1/pair", async (route) => {
        redemptions++;
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        await route.abort();
      });
      await submitCode(back, await launch.code(7));
      await back
        .getByRole("status")
        .filter({ hasText: /Pairing not confirmed/u })
        .waitFor();
      await back.waitForFunction(
        () => document.activeElement?.id === "pair-code",
      );
      await back.clock.fastForward(6000);
      assert.equal(redemptions, 1);
      assert.equal(await back.getByText("Browser paired.").count(), 0);
      await context.close();
      assert.equal((await fetch(origin)).status, 200); // Tab close is not shutdown.
      assert.ok(requests.length > 5);
      assert.equal(
        requests.every((seen) => seen === origin),
        true,
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
      launch.child.stdin.write("\x03");
      launch.child.stdin.end();
      await launch.closed;
    }
  },
);

void test(
  "active use is gesture-driven, minimal and confirmed by the server",
  { timeout: 30000 },
  async () => {
    const launch = start();
    const browser = await chromium.launch({
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "C" },
    });
    try {
      const origin = await launch.address();
      const page = await browser.newPage({
        viewport: { width: 320, height: 720 },
      });
      await page.clock.install();
      let generation = 1;
      let reads = 0;
      const signals: string[] = [];
      const timing = () => ({
        schemaVersion: 2,
        idleGeneration: generation,
        cooldownRemainingMs: 0,
        idleRemainingMs: 500_000,
        absoluteRemainingMs: 1_800_000,
      });
      await page.route("**/api/v1/state", async (route) => {
        const response = await route.fetch();
        reads++;
        await route.fulfill({
          response,
          json: { ...(await response.json()), timing: timing() },
        });
      });
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/api/v1/activity", async (route) => {
        signals.push(route.request().postData() ?? "");
        if (signals.length === 1) await hold;
        if (signals.length === 3) {
          await route.fulfill({
            status: 429,
            headers: { "Retry-After": "60" },
          });
          return;
        }
        generation++;
        if (signals.length === 2) {
          await route.abort();
          return;
        }
        await route.fulfill({
          json: {
            ...timing(),
            idleRemainingMs: 600_000,
            cooldownRemainingMs: 60_000,
          },
        });
      });
      await page.goto(origin);
      await pair(page, await launch.code(0));
      const stay = page.getByRole("button", { name: "Stay connected" });
      const live = page.getByRole("status");
      await page.clock.fastForward(390_000);
      await page.mouse.move(50, 50);
      await stay.focus();
      await stay.evaluate((el) => {
        if (el instanceof HTMLElement) el.click();
        window.scrollTo(0, 200);
        document.dispatchEvent(new InputEvent("input"));
      });
      await page.keyboard.press("a");
      assert.equal(signals.length, 0);
      await page.locator("h1").focus();
      await page.keyboard.press("Tab");
      await page
        .getByText("Checking connection…", { exact: true })
        .first()
        .waitFor();
      assert.ok(await stay.evaluate((el) => el === document.activeElement));
      await page.keyboard.press("Enter");
      await page.mouse.wheel(0, 100);
      await live.filter({ hasText: "Checking connection" }).waitFor();
      release();
      await live.filter({ hasText: "Idle timer extended" }).waitFor();
      await page.keyboard.press("Enter");
      await live.filter({ hasText: "Already extended" }).waitFor();
      assert.ok(await stay.evaluate((el) => el === document.activeElement));
      assert.equal(signals.length, 1);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await page.clock.fastForward(61_000);
      assert.equal(signals.length, 1);
      await page.keyboard.press("Enter");
      await live.filter({ hasText: "Already extended" }).waitFor();
      assert.equal(reads, 2);
      assert.equal(signals.length, 2);
      await page.mouse.wheel(0, 100);
      await page.getByText(/Available again in/u).waitFor();
      await setHidden(page, true);
      await page.keyboard.press("ArrowDown");
      await setHidden(page, false);
      await stay.waitFor();
      await stay.click();
      assert.equal(signals.length, 3);
      await page.clock.fastForward(61_000);
      await page.evaluate(() => {
        const input = document.createElement("textarea");
        document.body.append(input);
        input.focus();
      });
      await page.keyboard.insertText("private draft");
      await page.getByText(/Available again in/u).waitFor();
      assert.deepEqual(
        signals,
        [1, 2, 3, 3].map((expectedIdleGeneration) =>
          JSON.stringify({ expectedIdleGeneration }),
        ),
      );
      assert.deepEqual(
        await page.evaluate(() => [
          localStorage.length,
          sessionStorage.length,
          document.cookie,
        ]),
        [0, 0, ""],
      );
      assert.doesNotMatch(
        launch.diagnostics(),
        /private draft|expectedIdleGeneration/u,
      );
    } finally {
      await browser.close();
      launch.child.stdin.write("\x03");
      launch.child.stdin.end();
      await launch.closed;
    }
  },
);

void test(
  "paired Discovery decisions, exact display, focus recovery and sample lifecycle",
  { timeout: 40000 },
  async () => {
    const browser = await chromium.launch({
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "C" },
    });
    const launch = start();
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 960 },
      });
      page.setDefaultTimeout(6000);
      const origin = await launch.address();
      const external: string[] = [];
      page.on("request", (req) => {
        if (new URL(req.url()).origin !== origin)
          external.push(req.resourceType());
      });
      await page.goto(origin);
      await pair(page, await launch.code());
      await page.getByRole("button", { name: "Discovery" }).click();
      await page.getByText(/New idea ·/u).click();
      await page.locator("#idea-preview").fill("unsent idea");
      await setHidden(page, true);
      await setHidden(page, false);
      await page.getByText(/local idea preview was discarded/u).waitFor();
      await page.getByRole("button", { name: /Sample idea/u }).click();
      const button = (name: RegExp) => page.getByRole("button", { name });
      const radio = (name: RegExp) => page.getByRole("radio", { name });
      const question = page.getByRole("heading", {
        name: "Who may export the project summary?",
      });
      await question.waitFor();
      await page.getByText(/Sample ends first/u).waitFor();
      assert.equal(await page.locator("input[type=radio]:checked").count(), 0);
      await radio(/Owners only/u).check();
      await page.getByText(/Preview ·/u).waitFor();
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      const directory = new URL(".cache/control-room-evidence/", root);
      await mkdir(directory, { recursive: true });
      for (const [width, height] of [
        [1440, 960],
        [980, 1024],
        [390, 844],
        [320, 700],
      ] as const) {
        await page.setViewportSize({ width, height });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page
          .getByText("Local simulation", { exact: false })
          .first()
          .waitFor();
        const nav = page.getByRole("navigation", { name: "Control Room" });
        if (width === 1440)
          assert.ok(
            await nav.evaluate((el) => el.getBoundingClientRect().top < 30),
          );
        assert.ok(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth));
        await page.screenshot({
          path: fileURLToPath(
            new URL("discovery-" + width + ".png", directory),
          ),
          fullPage: true,
        });
      }
      await setHidden(page, true);
      await question.waitFor({ state: "detached" });
      await setHidden(page, false);
      await question.waitFor();
      assert.ok(await radio(/Owners only/u).isChecked());
      await button(/^Discuss$/u).click();
      await page.getByText("No answer was recorded.").waitFor();
      await page.waitForFunction(
        () => document.activeElement?.id === "discussion-heading",
      );
      await button(/Confirm answer/u).click();
      await radio(/Summary fields/u).check();
      await button(/Confirm answer/u).click();
      const answer = page.locator("#custom-answer");
      await answer.fill("Header only");
      await answer.evaluate((el: HTMLTextAreaElement) =>
        el.setSelectionRange(6, 6),
      );
      await setHidden(page, true);
      await answer.waitFor({ state: "detached" });
      await setHidden(page, false);
      await page.waitForFunction(
        () => document.activeElement?.id === "custom-answer",
      );
      await page.keyboard.type(" row");
      assert.equal(await answer.inputValue(), "Header row only");
      await button(/Confirm answer/u).click();
      await page.getByText("Keep the existing CSV name?").waitFor();
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.locator("#draft .saved").waitFor();
      assert.equal(await page.locator("#draft li").count(), 3);
      await page.screenshot({
        path: fileURLToPath(new URL("draft-progress.png", directory)),
        fullPage: true,
      });
      await page.setViewportSize({ width: 320, height: 700 });
      await button(/^Defer$/u).click();
      await button(/Prepare incomplete draft/u).click();
      await button(/Inspect incomplete draft/u).click();
      await page
        .getByRole("heading", { name: "Incomplete draft", exact: true })
        .waitFor();
      await button(/Back to decisions/u).click();
      await button(/Review File name/u).click();
      await button(/Revisit decision/u).click();
      await answer.fill("x\u202e<U+202E>\u001b<U+001B>\\u001b<a href='x'>");
      const draft = page.locator("#draft");
      assert.match(await draft.innerText(), /control\s+U\+001B/u);
      await button(/Confirm answer/u).click();
      const prepare = button(/Prepare specification/u);
      await prepare.waitFor();
      assert.equal(await button(/Review File name/u).innerText(), "Review");
      assert.match(
        await page.locator(".decision-row").last().ariaSnapshot(),
        /control U\+202E/u,
      );
      await page.screenshot({
        path: fileURLToPath(new URL("decision-summary.png", directory)),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.screenshot({
        path: fileURLToPath(new URL("summary-desktop.png", directory)),
        fullPage: true,
      });
      await prepare.click();
      await button(/Review specification/u).click();
      const overview = page.getByRole("region", {
        name: "Specification overview",
      });
      await overview.waitFor();
      for (const name of [
        "Outcome",
        "Scope",
        "Exclusions",
        "Acceptance criteria",
      ])
        await overview.getByRole("heading", { name, exact: true }).waitFor();
      assert.match(await overview.ariaSnapshot(), /control U\+202E/u);
      assert.match(await overview.ariaSnapshot(), /literal marker U\+202E/u);
      const disclosure = page
        .locator("summary")
        .filter({ hasText: "View exact specification" });
      assert.equal(await page.locator("pre").isVisible(), false);
      await page.screenshot({
        path: fileURLToPath(new URL("review-desktop.png", directory)),
        fullPage: true,
      });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.screenshot({
        path: fileURLToPath(new URL("review-mobile.png", directory)),
        fullPage: true,
      });
      await disclosure.press("Enter");
      const body = page.locator("pre");
      await body.waitFor();
      assert.equal(await body.locator("a,button,script").count(), 0);
      assert.match(await body.ariaSnapshot(), /control U\+202E/u);
      assert.match(await body.ariaSnapshot(), /literal marker U\+202E/u);
      assert.doesNotMatch((await body.textContent()) ?? "", /\u202e/u);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.screenshot({
        path: fileURLToPath(new URL("exact-review.png", directory)),
        fullPage: true,
      });
      await setHidden(page, true);
      await body.waitFor({ state: "detached" });
      await setHidden(page, false);
      await page.getByText(/Review closed while you were away/u).waitFor();
      await button(/^Export access/u).click();
      await page.getByText(/Reopening clears/u).waitFor();
      await button(/Revisit decision/u).click();
      await radio(/All project members/u).check();
      await button(/Confirm answer/u).click();
      await button(/^Included fields.*Refresh question/u).click();
      await radio(/Totals only/u).waitFor();
      await page.getByRole("button", { name: "Cancel sample" }).click();
      await page.getByRole("button", { name: /42@r1/u }).click();
      await page
        .getByRole("heading", { name: "No questions needed" })
        .waitFor();
      assert.equal(await question.count(), 0);
      await button(/Review specification/u).click();
      await page
        .getByRole("heading", { name: "Review specification", exact: true })
        .waitFor();
      assert.deepEqual(external, []);
    } finally {
      await browser.close();
      launch.child.stdin.end();
      await launch.closed;
    }
  },
);

void test(
  "Discovery reconciles loss, rejects stale input and keeps access expiry armed offline",
  { timeout: 35000 },
  async () => {
    const browser = await chromium.launch({
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "C" },
    });
    const launch = start();
    try {
      const page = await browser.newPage({
        viewport: { width: 640, height: 360 },
      });
      await page.clock.install();
      page.setDefaultTimeout(6000);
      const origin = await launch.address();
      await page.goto(origin);
      await pair(page, await launch.code());
      const button = (name: RegExp) => page.getByRole("button", { name });
      await button(/^Discovery$/u).click();
      let sends = 0;
      await page.route("**/api/v1/commands", async (route) => {
        sends++;
        if (sends === 1) {
          await route.fetch();
          await route.abort();
          return;
        }
        if (sends === 2) {
          // Another admitted command wins before this stale submission.
          const request = route.request();
          const data = JSON.parse(request.postData()!) as Record<
            string,
            unknown
          >;
          const prior = await route.fetch({
            postData: JSON.stringify({
              ...data,
              requestId: "concurrent",
              action: { type: "defer", questionId: "a-access" },
            }),
          });
          assert.equal(prior.status(), 200);
        }
        await route.continue();
      });
      await button(/Sample issue #42(?!@)/u).click();
      await page.getByRole("radio", { name: /Write your own/u }).check();
      const answer = page.locator("#custom-answer");
      await answer.fill("not the winning answer");
      await button(/Confirm answer/u).click();
      await page.getByText(/Unsent edits discarded: the sample/u).waitFor();
      assert.equal(sends, 2);
      assert.equal(await answer.inputValue(), "");
      await answer.fill("temporary");
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const badge = page.locator(".mode");
      assert.ok(
        await badge.evaluate((el) => el.getBoundingClientRect().top >= 0),
      );
      await page.route("**/api/v1/state", (route) => route.abort());
      await page.clock.fastForward(301000);
      await button(/Check again/u).waitFor();
      assert.equal(await answer.count(), 0);
      await page.clock.fastForward(301000);
      await page
        .getByRole("heading", { name: "Pair the Control Room" })
        .waitFor();
      assert.equal(sends, 2);
    } finally {
      await browser.close();
      launch.child.stdin.end();
      await launch.closed;
    }
  },
);

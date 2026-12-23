<script lang="ts">
  import { SvelteMap } from "svelte/reactivity";
  import { flushSync, onMount, tick } from "svelte";
  import type {
    ControlRoomState,
    PairReply,
    SessionTiming,
  } from "../../src/control-room/protocol.js";
  import {
    estimate,
    describe,
    type Deadlines,
  } from "../../src/control-room/deadlines.js";
  import "simar-ui/css/min";
  import "../shell.css";

  const sections = [
    "Control Room",
    "Discovery",
    "Activity",
    "Setup & readiness",
  ] as const;
  type Section = (typeof sections)[number];
  const pairedMessage = "Browser paired.";
  const offlineMessage =
    "The local launcher could not be reached. Private details are hidden. Check the launcher terminal, then try again.";

  let section: Section = $state("Control Room");
  let code = $state("");
  let reveal = $state(false);
  let mounted = $state(false);
  let busy = $state(false);
  let connected = $state(false);
  let projection: ControlRoomState | undefined = $state();
  let message = $state("");
  let entryError = $state("");
  let offline = $state(false);
  let checking = $state(false);
  let heading: HTMLHeadingElement | undefined = $state();
  let codeInput: HTMLInputElement | undefined = $state();
  let retryButton: HTMLButtonElement | undefined = $state();

  // The credential lives only in the closure of this document. It never goes
  // into SvelteKit load data, browser storage, navigation state, or a URL.
  let bearer: string | undefined;
  let generation = 0;
  let inFlight: AbortController | undefined;
  let deadlines: Deadlines | undefined;
  let status = $state<ReturnType<typeof describe>>();
  const spoken = new SvelteMap<string, number>();
  let focusPairing = false;
  let expiresAt: number | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let blurred = false;
  let firstRead = false;

  let pending = $state(false);
  let requested = false;
  let feedback = $state("");
  let feedbackUntil = 0;
  let initialGeneration = 0;
  let retryAt = 0;
  let cooldown = $state(0);
  let stayButton: HTMLButtonElement | undefined = $state();

  function cancelRead() {
    feedback = "";
    pending = false;
    requested = false;
    generation++;
    inFlight?.abort();
    inFlight = undefined;
    checking = false;
  }

  function forget() {
    cancelRead();
    clearTimeout(expiryTimer);
    expiryTimer = undefined;
    retryAt = cooldown = 0;
    expiresAt = undefined;
    status = undefined;
    deadlines = undefined;
    spoken.clear();
    focusPairing = false;
    firstRead = false;
    bearer = undefined;
    code = "";
    reveal = false;
    entryError = "";
    projection = undefined;
    connected = false;
    busy = false;
    offline = false;
    section = "Control Room";
  }

  function expireIfDue() {
    if (expiresAt === undefined || performance.now() < expiresAt) return false;
    const capped = deadlines && deadlines.cap <= deadlines.idle;
    forget();
    message = capped
      ? "The 60-minute launch limit has been reached locally. Check the terminal. After shutdown, run factory ui and open the new address."
      : "This browser’s pairing expired.";
    focusPairing = true;
    if (inForeground()) void restoreHeading(generation);
    return true;
  }

  function scheduleExpiry(initial = false) {
    clearTimeout(expiryTimer);
    const now = performance.now();
    if (expiresAt === undefined || expireIfDue()) return;
    let delay = expiresAt - now;
    if (deadlines && projection && inForeground()) {
      cooldown = Math.max(0, Math.ceil((retryAt - now) / 1000));
      if (feedback && now >= feedbackUntil) {
        feedback = "";
        message = "";
      }
      status = describe(deadlines, now, spoken);
      if (status.announcement)
        message = (initial ? pairedMessage + " " : "") + status.announcement;
      // Wake exactly at the next crossing even between display ticks.
      const next = delay > 120_000 ? 120_000 : delay > 30_000 ? 30_000 : 0;
      delay = Math.min(1000, delay - next);
    }
    expiryTimer = setTimeout(() => scheduleExpiry(), Math.ceil(delay));
  }

  async function focusHeading() {
    await tick();
    heading?.focus();
  }

  async function restoreHeading(when: number) {
    await tick();
    if (
      when === generation &&
      inForeground() &&
      document.activeElement === document.body
    ) {
      heading?.focus();
      focusPairing = false;
    }
  }

  function request(path: string, options: RequestInit) {
    return fetch(path, {
      ...options,
      mode: "same-origin",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
    });
  }

  function inForeground() {
    return (
      !blurred && document.visibilityState === "visible" && document.hasFocus()
    );
  }

  async function readState() {
    const activeBearer = bearer;
    if (!activeBearer || expireIfDue() || !inForeground()) return;
    cancelRead();
    const receivedFor = generation;
    const abort = new AbortController();
    inFlight = abort;
    projection = undefined;
    checking = true;
    message = "";
    const started = performance.now();
    try {
      const response = await request("/api/v1/state", {
        headers: { Authorization: `Bearer ${activeBearer}` },
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5500)]),
      });
      if (receivedFor !== generation || expireIfDue() || !inForeground())
        return;
      if (response.status === 401) {
        forget();
        message =
          "The launcher no longer accepts this pairing. Use the latest unused terminal code or request a replacement.";
        focusPairing = true;
        await restoreHeading(generation);
        return;
      }
      if (!response.ok) throw new Error();
      const result = (await response.json()) as ControlRoomState;
      if (receivedFor !== generation || expireIfDue() || !inForeground())
        return;
      // This shell has no fixture owner or workflow revisions yet.
      if (
        result.current !== null ||
        result.schemaVersion !== 1 ||
        result.version !== 0 ||
        expiresAt === undefined ||
        result.timing?.sample !== undefined
      )
        throw new Error("Unexpected shell state");
      deadlines = estimate(result.timing, started, expiresAt, deadlines);
      retryAt = Math.max(
        retryAt,
        performance.now() + result.timing.cooldownRemainingMs,
      );
      expiresAt = Math.min(deadlines.idle, deadlines.cap);
      if (expireIfDue()) return;
      const focusWasOnRetry = document.activeElement === retryButton;
      const initial = firstRead;
      projection = result;
      offline = false;
      firstRead = false;
      if (initial) {
        initialGeneration = deadlines.generation;
        message = pairedMessage;
      }
      scheduleExpiry(initial);
      if (initial || focusWasOnRetry) await restoreHeading(receivedFor);
    } catch {
      if (receivedFor !== generation || expireIfDue() || !inForeground())
        return;
      offline = true;
      message = offlineMessage;
    } finally {
      if (receivedFor === generation) checking = false;
    }
  }

  function reportRenewal(label: string, warning = "") {
    if (!status) return;
    feedback = label + ".";
    feedbackUntil = Math.min(
      performance.now() + 15_000,
      cooldown ? retryAt : Infinity,
    );
    message = [
      feedback,
      status.lead + ".",
      status.times + " (estimated).",
      warning,
    ].join(" ");
  }

  async function activity(explicit = false) {
    if (
      !bearer ||
      !projection ||
      !deadlines ||
      !inForeground() ||
      expireIfDue()
    )
      return;
    if (pending) {
      if (explicit) {
        requested = true;
        message = "Checking connection…";
      }
      return;
    }
    const started = performance.now();
    if (deadlines.idle >= deadlines.cap) {
      if (explicit) reportRenewal("The launch limit cannot be extended");
      return;
    }
    if (started < retryAt || deadlines.idle - started > 540_000) {
      if (explicit)
        reportRenewal(
          deadlines.generation > initialGeneration &&
            deadlines.idle - started > 540_000
            ? "Already extended"
            : "Please wait for the cooldown",
        );
      return;
    }

    const epoch = generation;
    const expectedIdleGeneration = deadlines.generation;
    const abort = new AbortController();
    inFlight = abort;
    feedback = "";
    pending = true;
    requested = explicit;
    if (explicit) message = "Checking connection…";
    try {
      const response = await request("/api/v1/activity", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + bearer,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expectedIdleGeneration }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5500)]),
      });
      if (epoch !== generation || expireIfDue() || !inForeground()) return;
      if (response.status === 401) {
        forget();
        message = "Pairing no longer valid. Check the launcher terminal.";
        focusPairing = true;
        await restoreHeading(generation);
        return;
      }
      if (response.status === 429) {
        const delay = Number(response.headers.get("Retry-After"));
        retryAt = Math.max(
          retryAt,
          performance.now() + 1000 * (delay > 0 && delay <= 60 ? delay : 60),
        );
        scheduleExpiry();
        if (requested)
          reportRenewal("Please wait for the cooldown", status?.announcement);
        return;
      }
      if (!response.ok) throw new Error();
      const timing = (await response.json()) as SessionTiming;
      if (epoch !== generation || expireIfDue() || !inForeground()) return;
      if (
        expiresAt === undefined ||
        timing.sample !== undefined ||
        timing.idleGeneration !== expectedIdleGeneration + 1
      )
        throw new Error();
      deadlines = estimate(timing, started, expiresAt, deadlines);
      expiresAt = Math.min(deadlines.idle, deadlines.cap);
      retryAt = performance.now() + 60_000;
      message = "";
      scheduleExpiry();
      if (requested) reportRenewal("Idle timer extended", status?.announcement);
    } catch {
      if (epoch !== generation || expireIfDue() || !inForeground()) return;
      const confirm = requested;
      const restore = document.activeElement === stayButton;
      const read = readState();
      const readEpoch = generation;
      await read;
      if (
        generation !== readEpoch ||
        !projection ||
        !deadlines ||
        !inForeground()
      )
        return;
      if (confirm)
        reportRenewal(
          deadlines.generation > expectedIdleGeneration
            ? "Already extended"
            : "Extension not confirmed",
          status?.announcement,
        );
      await tick();
      if (
        restore &&
        generation === readEpoch &&
        document.activeElement === document.body
      )
        stayButton?.focus();
    } finally {
      if (epoch === generation) {
        pending = false;
        requested = false;
      }
    }
  }

  function interaction(event: Event) {
    if (!event.isTrusted || !projection || event.defaultPrevented) return;
    if (event instanceof KeyboardEvent) {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        ![
          "Tab",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Home",
          "End",
          "PageUp",
          "PageDown",
          " ",
        ].includes(event.key)
      )
        return;
      if (
        event.key === " " &&
        event.target instanceof Element &&
        event.target.closest("button,input,textarea,select,[contenteditable]")
      )
        return;
    } else if (event.type === "click") {
      // Opt in only non-command controls; submit, retry and renewal own their gestures.
      if (!(
        event.target instanceof Element &&
        event.target.closest("nav button, a.skip")
      ))
        return;
    } else if (
      event instanceof WheelEvent &&
      (event.ctrlKey || (!event.deltaX && !event.deltaY))
    )
      return;
    else if (event.type === "input" && !(event instanceof InputEvent)) return;
    void activity();
  }

  function retryState() {
    if (!checking) void readState();
  }

  async function pair(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !mounted) return;
    const grouped = /^[0-9a-f]{32}$/iu.test(code)
      ? code.match(/.{8}/gu)?.join("-")
      : code;
    code = "";
    reveal = false;
    message = "";
    entryError = "";
    if (!grouped || !/^[0-9a-f]{8}(?:-[0-9a-f]{8}){3}$/iu.test(grouped)) {
      await tick();
      entryError =
        "Enter 32 hexadecimal digits, with or without hyphens between groups of eight.";
      codeInput?.focus();
      return;
    }
    cancelRead();
    const sentFor = generation;
    const abort = new AbortController();
    const previousFocus = document.activeElement;
    inFlight = abort;
    const body = JSON.stringify({ code: grouped });
    busy = true;
    const started = performance.now();
    try {
      const response = await request("/api/v1/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5500)]),
      });
      if (sentFor !== generation) return;
      if (!response.ok) {
        if (response.status !== 401) throw new Error();
        entryError =
          "That code didn’t work. Check the latest code or request a replacement.";
        return;
      }
      const reply = (await response.json()) as PairReply;
      if (sentFor !== generation) return;
      if (
        typeof reply.bearer !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/u.test(reply.bearer) ||
        !Number.isSafeInteger(reply.expiresInMs) ||
        reply.expiresInMs < 1 ||
        reply.expiresInMs > 600_000
      )
        throw new Error();
      bearer = reply.bearer;
      // This deadline only clears local state. Only a confirmed new generation can extend idle, and
      // the server still enforces its own monotonic expiry on every request.
      expiresAt = started + reply.expiresInMs;
      firstRead = true;
      connected = true;
      busy = false;
      scheduleExpiry();
      await readState();
    } catch {
      if (sentFor === generation)
        entryError =
          "Pairing not confirmed. Don’t reuse that code. Request a replacement.";
    } finally {
      if (sentFor === generation) {
        busy = false;
        await tick();
        if (
          sentFor === generation &&
          !connected &&
          inForeground() &&
          (document.activeElement === document.body ||
            document.activeElement === previousFocus)
        )
          codeInput?.focus();
      }
    }
  }

  function conceal() {
    if (!bearer) return;
    cancelRead();
    projection = undefined;
    if (!offline) message = "";
    scheduleExpiry();
  }

  function onBlur() {
    blurred = true;
    conceal();
  }

  function onFocus() {
    blurred = false;
    if (focusPairing) void restoreHeading(generation);
    void readState();
  }

  function onVisibility() {
    if (document.visibilityState === "visible" && document.hasFocus())
      onFocus();
    else conceal();
  }

  function onPageHide() {
    flushSync(() => {
      forget();
      message = "";
    });
  }

  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) {
      forget();
      message =
        "This page was restored. Request a replacement code to reconnect.";
    }
  }

  onMount(() => {
    mounted = true;
    const events = ["keydown", "click", "wheel", "touchmove", "input"];
    for (const name of events)
      document.addEventListener(name, interaction, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      for (const name of events)
        document.removeEventListener(name, interaction);
      document.removeEventListener("visibilitychange", onVisibility);
      forget();
    };
  });

  async function changeSection(next: Section) {
    // Section names are public. Navigating them cannot reveal a projection
    // or issue a protected request while the pairing is being checked.
    if (!connected || expireIfDue() || next === section) return;
    section = next;
    await focusHeading();
  }
</script>

{#snippet replacementHelp()}
  <p class="hint">
    Replacement immediately disconnects the paired tab and loses unsent edits,
    even if replacement fails. For a fresh code, type <kbd>pair</kbd> and press Enter
    in the launcher terminal.
  </p>
{/snippet}

<svelte:head>
  <title>Factory Control Room</title>
  <meta
    name="description"
    content="The Factory’s local, terminal-paired Control Room."
  />
</svelte:head>

<svelte:window
  onfocus={onFocus}
  onblur={onBlur}
  onoffline={() => {
    if (!bearer || expireIfDue()) return;
    conceal();
    offline = true;
    message = offlineMessage;
  }}
  onpagehide={onPageHide}
  onpageshow={onPageShow}
/>

<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <div class="brand">
    <span class="stamp" aria-hidden="true">F</span>
    <div>
      <div class="wordmark">Factory</div>
      <p>Ideas in. Quality software out.</p>
    </div>
  </div>
  {#if connected}
    <span class="mode"><span aria-hidden="true">●</span> Local simulation</span>
  {/if}
</header>

<div class:paired={connected} class="frame">
  {#if connected}
    <nav aria-label="Control Room">
      {#each sections as item (item)}
        <button
          type="button"
          aria-current={section === item ? "page" : undefined}
          onclick={() => void changeSection(item)}
        >
          {item}
        </button>
      {/each}
    </nav>
  {/if}

  <main id="main" tabindex="-1" class:gate={!connected}>
    <p
      class="status"
      class:spoken={!!entryError ||
        (!!projection &&
          (!!status?.warning || !!feedback || pending) &&
          !!message)}
      class:ok={message === pairedMessage}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {entryError || message}
    </p>
    {#if !connected}
      <section class="panel pairing" aria-labelledby="pair-heading">
        <h1 id="pair-heading" tabindex="-1" bind:this={heading}>
          Pair the Control Room
        </h1>
        <p>
          Check the browser profile and match the full address to your terminal.
          Keep the terminal open to run the Control Room.
        </p>
        <p id="code-help">
          Paste or type 32 hex digits, with or without hyphens, then choose Pair
          this browser. Single use, up to 2 minutes from issue or 5 incorrect
          attempts shared across tabs. Code expiry won’t disconnect a paired
          tab.
        </p>
        <form onsubmit={(event) => void pair(event)}>
          {#if entryError}<div id="code-error" class="status">
              {entryError}
            </div>{/if}
          <label for="pair-code">Pairing code</label>
          <input
            id="pair-code"
            class="control"
            type={reveal ? "text" : "password"}
            bind:value={code}
            bind:this={codeInput}
            disabled={!mounted || busy}
            aria-describedby={entryError ? "code-error code-help" : "code-help"}
            aria-invalid={entryError ? "true" : undefined}
            onbeforeinput={(event) => {
              // Single-line inputs silently strip embedded line breaks on paste.
              if (
                event.inputType === "insertFromPaste" &&
                /[\r\n]/u.test(event.data ?? "")
              ) {
                event.preventDefault();
                code = "";
                reveal = false;
                message = "";
                entryError = "Paste only the code, without line breaks.";
              }
            }}
            maxlength="80"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
          <button
            type="button"
            class="reveal"
            disabled={!mounted || busy}
            onclick={() => (reveal = !reveal)}
          >
            {reveal ? "Hide code" : "Show code"}
          </button>
          <button
            class="key key--accent primary"
            type="submit"
            disabled={!mounted || busy}
          >
            {busy ? "Pairing…" : "Pair this browser"}
          </button>
        </form>
        {@render replacementHelp()}
        <p class="hint">
          If the launcher has stopped, run <kbd>factory ui</kbd> and open the new
          address.
        </p>
        <noscript><p>Enable JavaScript to pair this browser.</p></noscript>
      </section>
    {:else}
      <h1 tabindex="-1" bind:this={heading}>{section}</h1>
      {#if projection && status}
        <section class="session" aria-label="Session deadlines">
          <h2>{status.lead}</h2>
          <p>{status.times} (estimated)</p>
          {#if status.warning}
            <p class="limited">{status.warning}</p>
          {/if}
          <p>{status.recovery}</p>
          <button
            type="button"
            class="stay"
            bind:this={stayButton}
            aria-describedby="renewal-help"
            onclick={(event) => {
              if (event.isTrusted) void activity(true);
            }}
          >
            Stay connected
          </button>
          <p id="renewal-help">
            {pending
              ? "Checking connection…"
              : !status.canReset
                ? "The launch limit cannot be extended."
                : cooldown
                  ? "Idle reset is cooling down."
                  : "Resets idle only."}
          </p>
          {#if cooldown && status.canReset && !pending}<p>
              Available again in {cooldown} s.
            </p>{/if}
          {#if feedback && !pending}<p class="ok">{feedback}</p>{/if}
        </section>
      {/if}
      {#if !projection}
        <section class="panel pairing details">
          {#if checking}
            <p>Checking browser pairing…</p>
          {:else if !offline}
            <p>Private details are hidden while this page is inactive.</p>
          {/if}
          {#if offline}
            <button
              class="key key--accent primary"
              type="button"
              aria-disabled={checking ? "true" : undefined}
              bind:this={retryButton}
              onclick={retryState}
            >
              Check again
            </button>
            <p class="hint">
              If the launcher stopped, start <kbd>factory ui</kbd> again in your terminal
              and open the new address.
            </p>
          {/if}
        </section>
      {:else if section === "Control Room"}
        <p class="intro">This launch is ready. No work is running.</p>
        <ol class="assembly" aria-label="Work in this launch">
          <li class="panel">
            <h2>Previous</h2>
            <p>No activity yet.</p>
          </li>
          <li class="panel current">
            <h2>Current</h2>
            <p>No sample running.</p>
          </li>
          <li class="panel">
            <h2>Future</h2>
            <p>
              Nothing is queued. Browser demos aren’t available in this slice.
            </p>
          </li>
        </ol>
      {:else if section === "Discovery"}
        <section class="panel details">
          <h2>Local examples</h2>
          <p>
            Browser discovery isn’t available yet. Run <kbd>factory demo</kbd> in
            a separate terminal to try a sample.
          </p>
          <p>Factory does not analyze real ideas or look up live issues.</p>
        </section>
      {:else if section === "Activity"}
        <section class="panel details">
          <h2>This launch</h2>
          <p>No activity yet.</p>
        </section>
      {:else}
        <section class="panel details">
          <h2>Local readiness</h2>
          <dl>
            <div>
              <dt>Node.js</dt>
              <dd class="ok">Ready · {projection.readiness.runtime}</dd>
            </div>
            <div>
              <dt>Launcher and terminal</dt>
              <dd class="ok">Ready · foreground, IPv4 loopback</dd>
            </div>
            <div>
              <dt>Control Room build</dt>
              <dd class="ok">Ready · matching production build</dd>
            </div>
            <div>
              <dt>Simulation fixtures</dt>
              <dd>Available in the CLI only</dd>
            </div>
            <div>
              <dt>Live integrations and execution</dt>
              <dd class="limited">Unavailable</dd>
            </div>
            <div>
              <dt>Credentials</dt>
              <dd>Unchecked</dd>
            </div>
          </dl>
        </section>
        <section class="panel details">
          <h2>Pair again or stop</h2>
          {@render replacementHelp()}
          <p>Reloading or opening another tab requires a new code.</p>
          <p>
            Press <kbd>Ctrl+C</kbd> in the launcher terminal to stop. Closing the
            browser does not stop the launcher.
          </p>
        </section>
      {/if}
    {/if}
  </main>
</div>

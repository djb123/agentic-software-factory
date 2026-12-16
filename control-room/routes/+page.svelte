<script lang="ts">
  import { flushSync, onMount, tick } from "svelte";
  import type {
    ControlRoomState,
    PairReply,
  } from "../../src/control-room/protocol.js";
  import "../vendor/simar-ui/simar-ui.min.css";
  import "../shell.css";

  const sections = [
    "Control Room",
    "Discovery",
    "Activity",
    "Setup & readiness",
  ] as const;
  type Section = (typeof sections)[number];

  let section: Section = $state("Control Room");
  let code = $state("");
  let reveal = $state(false);
  let mounted = $state(false);
  let busy = $state(false);
  let connected = $state(false);
  let projection: ControlRoomState | undefined = $state();
  let message = $state("");
  let offline = $state(false);
  let sessionExpired = $state(false);
  let heading: HTMLHeadingElement | undefined = $state();

  // The credential lives only in the closure of this document. It never goes
  // into SvelteKit load data, browser storage, navigation state, or a URL.
  let bearer: string | undefined;
  let generation = 0;
  let inFlight: AbortController | undefined;
  let expiresAt: number | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelRead() {
    generation++;
    inFlight?.abort();
    inFlight = undefined;
  }

  function forget() {
    cancelRead();
    clearTimeout(expiryTimer);
    expiryTimer = undefined;
    expiresAt = undefined;
    bearer = undefined;
    code = "";
    reveal = false;
    projection = undefined;
    connected = false;
    busy = false;
    offline = false;
    sessionExpired = false;
    section = "Control Room";
  }

  function expireIfDue() {
    if (expiresAt === undefined || performance.now() < expiresAt) return false;
    forget();
    sessionExpired = true;
    message = "The Control Room session expired.";
    return true;
  }

  function scheduleExpiry() {
    if (expiresAt === undefined || expireIfDue()) return;
    expiryTimer = setTimeout(
      scheduleExpiry,
      Math.ceil(expiresAt - performance.now()),
    );
  }

  async function focusHeading() {
    await tick();
    heading?.focus();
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

  async function readState(initial = false) {
    const activeBearer = bearer;
    if (!activeBearer || expireIfDue()) return;
    cancelRead();
    const receivedFor = generation;
    const abort = new AbortController();
    inFlight = abort;
    projection = undefined;
    if (offline) message = "";
    offline = false;
    try {
      const response = await request("/api/v1/state", {
        headers: { Authorization: `Bearer ${activeBearer}` },
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5500)]),
      });
      if (receivedFor !== generation || expireIfDue()) return;
      if (response.status === 401) {
        forget();
        message =
          "The launcher no longer accepts this pairing. If a new code was issued in the terminal, it replaced this pairing.";
        await focusHeading();
        return;
      }
      if (!response.ok) throw new Error();
      const result = (await response.json()) as ControlRoomState;
      if (receivedFor !== generation || expireIfDue()) return;
      projection = result;
      if (initial) {
        message = "Browser paired.";
        await focusHeading();
      }
    } catch {
      if (receivedFor !== generation || expireIfDue()) return;
      offline = true;
      message =
        "The local launcher could not be reached. Private details are hidden.";
    }
  }

  async function pair(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !mounted || !code.trim()) return;
    cancelRead();
    const sentFor = generation;
    const abort = new AbortController();
    inFlight = abort;
    const body = JSON.stringify({ code: code.trim() });
    code = "";
    reveal = false;
    busy = true;
    message = "";
    try {
      const response = await request("/api/v1/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5500)]),
      });
      if (sentFor !== generation) return;
      if (!response.ok) {
        message =
          response.status === 401
            ? "That code didn’t work. Check the terminal or type pair for a new code."
            : "Pairing could not be completed. Check your terminal and try a new code.";
        return;
      }
      const reply = (await response.json()) as PairReply;
      if (sentFor !== generation) return;
      if (!Number.isSafeInteger(reply.expiresInMs) || reply.expiresInMs < 1)
        throw new Error();
      bearer = reply.bearer;
      // This deadline only clears local state. Rechecks never extend it, and
      // the server still enforces its own monotonic expiry on every request.
      expiresAt = performance.now() + reply.expiresInMs;
      connected = true;
      busy = false;
      scheduleExpiry();
      await readState(true);
    } catch {
      if (sentFor === generation)
        message =
          "Pairing could not be confirmed. Check your terminal and request a new code.";
    } finally {
      if (sentFor === generation) busy = false;
    }
  }

  function conceal() {
    if (!bearer) return;
    cancelRead();
    projection = undefined;
  }

  function onVisibility() {
    if (document.visibilityState === "visible") void readState();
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
        "This page was restored. Type pair in your terminal to connect again.";
    }
  }

  onMount(() => {
    mounted = true;
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      forget();
    };
  });

  async function changeSection(next: Section) {
    if (!projection || next === section) return;
    section = next;
    await focusHeading();
  }
</script>

<svelte:head>
  <title>Factory Control Room</title>
  <meta
    name="description"
    content="The Factory’s local, terminal-paired Control Room."
  />
</svelte:head>

<svelte:window
  onfocus={() => void readState()}
  onblur={conceal}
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
  {#if projection}
    <span class="mode"><span aria-hidden="true">●</span> Local simulation</span>
  {/if}
</header>

<div class:paired={projection} class="frame">
  {#if projection}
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

  <main id="main" tabindex="-1" class:gate={!projection}>
    <p class="status" class:ok={message === "Browser paired."} role="status">
      {message}
    </p>
    {#if sessionExpired}
      <section class="panel pairing">
        <h1 tabindex="-1" bind:this={heading}>Start a new session</h1>
        <p>
          Run <kbd>factory ui</kbd> in your terminal and open the new address to pair.
        </p>
      </section>
    {:else if !connected}
      <section class="panel pairing" aria-labelledby="pair-heading">
        <h1 id="pair-heading" tabindex="-1" bind:this={heading}>
          Pair the Control Room
        </h1>
        <p>
          Enter the one-time code shown in the terminal that launched Factory.
        </p>
        <form onsubmit={(event) => void pair(event)}>
          <label for="pair-code">Pairing code</label>
          <input
            id="pair-code"
            class="control"
            type={reveal ? "text" : "password"}
            bind:value={code}
            disabled={!mounted || busy}
            maxlength="80"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            required
          />
          <label class="reveal">
            <input
              type="checkbox"
              bind:checked={reveal}
              disabled={!mounted || busy}
            /> Show code
          </label>
          <button
            class="key key--accent primary"
            type="submit"
            disabled={!mounted || busy}
          >
            {busy ? "Pairing…" : "Pair this browser"}
          </button>
        </form>
        <p class="hint">
          Need a fresh code? Type <kbd>pair</kbd> and press Enter in the terminal.
        </p>
        <noscript><p>Enable JavaScript to pair this browser.</p></noscript>
      </section>
    {:else if !projection}
      <section class="panel pairing">
        <h1 tabindex="-1" bind:this={heading}>Check the local connection</h1>
        {#if offline}
          <button
            class="key key--accent primary"
            type="button"
            onclick={() => void readState()}
          >
            Check again
          </button>
          <p class="hint">
            If the launcher stopped, start <kbd>factory ui</kbd> again in your terminal.
          </p>
        {:else}
          <p>Checking browser pairing…</p>
        {/if}
      </section>
    {:else}
      <h1 tabindex="-1" bind:this={heading}>{section}</h1>
      {#if section === "Control Room"}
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
          <p>
            Type <kbd>pair</kbd> in the launcher terminal to replace the current pairing.
            Reloading or opening another tab requires a new code.
          </p>
          <p>
            Press <kbd>Ctrl+C</kbd> in the launcher terminal to stop. Closing the
            browser does not stop the launcher.
          </p>
        </section>
      {/if}
    {/if}
  </main>
</div>

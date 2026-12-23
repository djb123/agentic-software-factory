<script lang="ts">
  import type {
    CommandReply,
    Detail,
  } from "../../src/control-room/protocol.js";
  import { openEditor, matches, type Editor } from "./editor.js";
  import DiscoveryWorkspace from "./DiscoveryWorkspace.svelte";
  import type { Intent, Command } from "../../src/control-room/protocol.js";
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
  let lossNotice = $state("");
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

  let editor = $state<Editor>();
  let detail = $state<Detail>();
  let caret:
    | {
        id: string;
        start: number;
        end: number;
        direction: "forward" | "backward" | "none";
      }
    | undefined;

  function rememberFocus() {
    if (document.querySelector<HTMLTextAreaElement>("#idea-preview")?.value)
      lossNotice =
        "The local idea preview was discarded when you left. Nothing was sent.";
    if (detail?.kind === "review" && !unsettled)
      lossNotice =
        "Review closed while you were away. Open it again to see the latest draft.";
    const el = document.activeElement;
    if (!projection || !editor) return;
    if (el instanceof HTMLTextAreaElement && el.id === "custom-answer")
      caret = {
        id: el.id,
        start: el.selectionStart,
        end: el.selectionEnd,
        direction: el.selectionDirection,
      };
    else if (el instanceof HTMLInputElement && el.name === "decision")
      caret = { id: el.id, start: 0, end: 0, direction: "none" };
    else caret = undefined;
  }
  async function restoreEditor(epoch: number) {
    await tick();
    if (epoch !== generation || !inForeground() || !projection || !caret)
      return;
    const saved = caret;
    caret = undefined;
    if (document.activeElement !== document.body) return;
    const el = document.getElementById(saved.id);
    el?.focus();
    if (el instanceof HTMLTextAreaElement)
      el.setSelectionRange(saved.start, saved.end, saved.direction);
  }
  function forget() {
    lossNotice = "";
    editor = undefined;
    detail = undefined;
    caret = undefined;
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
    recordedText = {};
    lastVersion = 0;
    unsettled = undefined;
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
    const loss =
      editor?.text || editor?.choice ? " Unsent edits were discarded." : "";
    const capped = deadlines && deadlines.cap <= deadlines.idle;
    forget();
    message = capped
      ? "The 60-minute launch limit has been reached locally. Check the terminal. After shutdown, run factory ui and open the new address." +
        loss
      : "This browser’s pairing expired." + loss;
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
      if (deadlines.sample) {
        if (now >= deadlines.sample.end) {
          delete deadlines.sample;
          expiryTimer = setTimeout(() => scheduleExpiry(), Math.ceil(delay));
          void readState();
          return;
        }
        delay = Math.min(delay, deadlines.sample.end - now);
      }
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

  // Always reconcile a command with a protected
  // read, including after a lost response; never replay an uncertain command.
  // Only show custom answers confirmed in this document, never in normal HTTP state.
  let recordedText = $state<Record<string, string>>({});
  let lastVersion = 0;
  let unsettled:
    { id: string; settleBy: number; action: Intent["type"] } | undefined;
  async function send(action: Intent) {
    if (!projection || !bearer || !inForeground() || expireIfDue() || unsettled)
      return;
    lossNotice = "";
    const current = projection.current;
    const command: Command = {
      requestId: crypto.randomUUID(),
      expectedVersion: projection.version,
      sessionId: current?.sessionId ?? null,
      expectedRevision: current?.revision ?? null,
      action,
    };
    const auth = bearer;
    unsettled = {
      action: action.type,
      id: command.requestId,
      settleBy: performance.now() + 5500,
    };
    conceal();
    const epoch = generation;
    checking = true;
    let reply: CommandReply | undefined;
    try {
      const response = await request("/api/v1/commands", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + auth,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(5500),
      });
      if (epoch !== generation || !inForeground() || expireIfDue()) return;
      if (response.status === 401) {
        forget();
        message = "Pairing revoked or expired. Unsent edits were discarded.";
        focusPairing = true;
        await restoreHeading(generation);
        return;
      }
      if (response.ok) reply = (await response.json()) as CommandReply;
      if (
        !response.ok &&
        auth === bearer &&
        unsettled?.id === command.requestId
      )
        unsettled.settleBy = 0;
    } catch {
      // The receipt, not network success, determines the outcome.
    }
    if (epoch !== generation || !inForeground() || expireIfDue()) return;
    await readState(reply);
    if (
      projection &&
      inForeground() &&
      document.activeElement === document.body
    ) {
      const target =
        document.getElementById("discussion-heading") ??
        document.getElementById("work-heading") ??
        heading;
      target?.focus();
    }
  }

  async function readState(reply?: CommandReply) {
    const activeBearer = bearer;
    if (!activeBearer || expireIfDue() || !inForeground()) return;
    cancelRead();
    rememberFocus();
    detail = undefined;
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
          "The launcher no longer accepts this pairing. Unsent edits were discarded. Use the latest unused terminal code or request a replacement.";
        focusPairing = true;
        await restoreHeading(generation);
        return;
      }
      if (!response.ok) throw new Error();
      const result = (await response.json()) as ControlRoomState;
      if (receivedFor !== generation || expireIfDue() || !inForeground())
        return;
      if (
        result.schemaVersion !== 1 ||
        result.simulation !== true ||
        !Number.isSafeInteger(result.version) ||
        result.version < lastVersion ||
        expiresAt === undefined ||
        result.timing?.sample?.sessionId !== result.current?.sessionId
      )
        throw new Error("Unexpected shell state");
      if (deadlines?.sample && deadlines.sample.end <= started)
        delete deadlines.sample;
      deadlines = estimate(result.timing, started, expiresAt, deadlines);
      if (deadlines.sample && deadlines.sample.end <= performance.now())
        throw new Error("Verify sample expiry");
      const previousVersion = lastVersion;
      lastVersion = result.version;
      let applied = false;
      if (unsettled) {
        const id = unsettled.id;
        const receipt = result.receipts.find((r) => r.requestId === id);
        if (!receipt) {
          const wait = unsettled.settleBy - started;
          if (wait > 0) {
            await new Promise((resolve) => setTimeout(resolve, wait));
            if (receivedFor === generation) await readState();
            return;
          }
          message =
            result.receipts.length >= 256
              ? "This session has reached its limit. Restart the Control Room to continue."
              : "We couldn’t confirm your change. Check the latest answers before continuing.";
        } else {
          const fresh = receipt.version === result.version;
          applied =
            fresh &&
            receipt.outcome === "accepted" &&
            !["discuss", "review"].includes(unsettled.action);
          if (
            fresh &&
            reply?.receipt?.requestId === id &&
            reply.state.current?.sessionId === result.current?.sessionId &&
            section === "Discovery"
          )
            detail = reply.detail;
          if (!fresh)
            message = "The sample changed. Check the refreshed decisions.";
          else if (detail?.kind === "blocked") message = detail.nextAction;
          else if (!detail && ["review", "discuss"].includes(unsettled.action))
            message = "Detail unavailable. Reopen it from the current sample.";
          else if (applied)
            message =
              (
                {
                  answer: "Answer recorded.",
                  defer: "Decision deferred.",
                  revisit: "Decision reopened.",
                  refresh: "Question refreshed.",
                  draft: "Draft prepared. Open review to inspect it.",
                  cancel: "Sample cancelled. Unsent edits discarded.",
                  "start-demo": "Sample started.",
                } as Record<string, string>
              )[unsettled.action] ?? "";
        }
        if (
          applied &&
          unsettled.action === "answer" &&
          editor?.text &&
          editor.sessionId === result.current?.sessionId &&
          (!editor.choice || editor.choice === "custom")
        )
          recordedText[editor.step] = editor.text;
        unsettled = undefined;
      }
      if (
        !result.current ||
        (previousVersion !== result.version &&
          (!applied || result.version !== previousVersion + 1))
      )
        recordedText = {};
      else
        for (const id of Object.keys(recordedText))
          if (
            !result.current.steps.some(
              (item) => item.question.id === id && item.status === "answered",
            )
          )
            delete recordedText[id];
      if (applied || !editor || !matches(editor, result.current)) {
        if (!applied && (editor?.choice || editor?.text))
          lossNotice =
            "Unsent edits discarded: the sample ended or the decisions changed.";
        editor = result.current ? openEditor(result.current) : undefined;
        caret = undefined;
      }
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
      if (caret) await restoreEditor(receivedFor);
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
        message =
          "Pairing no longer valid. Unsent edits discarded. Check the launcher terminal.";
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
        timing.sample?.sessionId !== projection?.current?.sessionId ||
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
        event.target.closest("nav button, a.skip, a.draft-link")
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
    rememberFocus();
    detail = undefined;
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
    detail = undefined;
    caret = undefined;
    if (document.querySelector<HTMLTextAreaElement>("#idea-preview")?.value)
      lossNotice =
        "The local idea preview was discarded when you left. Nothing was sent.";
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
    <span class="stamp" aria-hidden="true"></span>
    <div>
      <div class="wordmark">Factory</div>
      <p>Ideas in. Quality software out.</p>
    </div>
  </div>
  {#if connected}
    <nav aria-label="Control Room">
      {#each sections as item (item)}
        <button
          type="button"
          aria-label={item}
          aria-current={section === item ? "page" : undefined}
          onclick={() => void changeSection(item)}
        >
          {#if item === "Setup & readiness"}Setup<span class="long-name">
              &nbsp;&amp; readiness
            </span>{:else}{item}{/if}
        </button>
      {/each}
    </nav>
    <span class="mode"><span aria-hidden="true">●</span> Local simulation</span>
  {/if}
</header>

<div
  class:discovery={connected && section === "Discovery"}
  class:paired={connected}
  class="frame"
>
  <main id="main" tabindex="-1" class:gate={!connected}>
    <p
      class="status"
      class:spoken={!!entryError ||
        ((message === "Sample started." || message === "Answer recorded.") &&
          !lossNotice) ||
        (!!projection &&
          (!!status?.warning || !!feedback || pending) &&
          !!message)}
      class:ok={message === pairedMessage}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {entryError ||
        (projection && lossNotice ? lossNotice + " " : "") + message}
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
      <h1
        class:spoken={section === "Discovery" && !!projection}
        tabindex="-1"
        bind:this={heading}
      >
        {section}
      </h1>
      {#if projection && lossNotice && (status?.warning || feedback || pending)}<p
          class="limited"
        >
          {lossNotice}
        </p>{/if}
      {#if projection && section === "Discovery"}
        <DiscoveryWorkspace
          state={projection}
          {recordedText}
          answerRecorded={message === "Answer recorded."}
          warning={status?.warning ?? ""}
          bind:editor
          bind:detail
          announce={(text) => (message = text)}
          send={(action) => void send(action)}
        />
      {/if}
      {#if projection && status}
        <section class="session" aria-label="Session deadlines">
          <div class="session-info">
            <h2>{status.lead}</h2>
            <p>{status.times} (estimated)</p>
            {#if status.warning}
              <p class="limited">{status.warning}</p>
            {/if}
            <p>
              {status.recovery}
              {projection.current
                ? "More connection time won’t extend this five-minute sample."
                : ""}
            </p>
          </div>
          <div class="session-action">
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
                    ? "Idle time recently renewed."
                    : "Resets idle only."}
            </p>
            {#if cooldown && status.canReset && !pending}<p>
                Available again in {cooldown} s.
              </p>{/if}
            {#if feedback && !pending}<p class="ok">{feedback}</p>{/if}
          </div>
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
        <p class="intro">
          {projection.current
            ? "A local sample is open in Discovery."
            : "This launch is ready. No work is running."}
        </p>
        <ol class="assembly" aria-label="Work in this launch">
          <li class="panel">
            <h2>Previous</h2>
            <p>
              {projection.previous
                ? "Sample " + projection.previous.outcome + "."
                : "No activity yet."}
            </p>
          </li>
          <li class="panel current">
            <h2>Current</h2>
            <p>
              {projection.current
                ? "Project export · " + projection.current.fixtureId
                : "No sample running."}
            </p>
          </li>
          <li class="panel">
            <h2>Future</h2>
            <p>Nothing is queued.</p>
          </li>
        </ol>
      {:else if section === "Activity"}
        <section class="panel details">
          <h2>This launch</h2>
          {#each projection.activity as item (item.version)}<p>
              Sample · {item.kind}
            </p>{:else}<p>No activity yet.</p>{/each}
        </section>
      {:else if section === "Setup & readiness"}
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
              <dd>Local samples · Discovery and CLI</dd>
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

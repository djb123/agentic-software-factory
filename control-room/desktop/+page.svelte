<script lang="ts">
  import { onMount, tick } from "svelte";
  import "simar-ui/css/min";
  import "../shell.css";
  import Header, { type Section } from "../routes/Header.svelte";
  import DiscoveryWorkspace from "../routes/DiscoveryWorkspace.svelte";
  import { openEditor, matches, type Editor } from "../routes/editor.js";
  import type {
    DesktopBridge,
    DesktopState,
    Reply,
    Input,
    Operation,
  } from "../../src/desktop/bridge.js";
  import type { Intent, Detail } from "../../src/control-room/protocol.js";

  let section = $state<Section>("Control Room");
  let projection = $state<DesktopState>();
  let editor = $state<Editor>();
  let detail = $state<Detail>();
  let recordedText = $state<Record<string, string>>({});
  let message = $state("");
  let failed = $state(false);
  let confirming = $state(false);
  let heading: HTMLHeadingElement;
  let epoch = 0;
  let version = 0;
  let pending: { op: Operation; input: Input; action: Intent } | undefined;
  let reviewClosed = false;
  let caret:
    | {
        id: string;
        start: number;
        end: number;
        direction: "forward" | "backward" | "none";
      }
    | undefined;
  const bridge = () =>
    (window as unknown as Window & { factory: DesktopBridge }).factory;
  function hide() {
    epoch++;
    if (projection) {
      const el = document.activeElement;
      caret =
        el instanceof HTMLTextAreaElement
          ? {
              id: el.id,
              start: el.selectionStart,
              end: el.selectionEnd,
              direction: el.selectionDirection,
            }
          : el instanceof HTMLInputElement
            ? { id: el.id, start: 0, end: 0, direction: "none" }
            : undefined;
    }
    if (detail?.kind === "review") reviewClosed = true;
    projection = undefined;
    detail = undefined;
    confirming = false;
    message = "";
    failed = false;
  }
  function current(id: number) {
    return id === epoch && document.hasFocus() && !document.hidden;
  }
  async function read(reply?: Reply | null) {
    hide();
    const id = epoch;
    if (!current(id)) return;
    const result = await bridge()
      .state()
      .catch(() => null);
    if (!current(id)) return;
    if (!result || result.version < version) {
      failed = true;
      return;
    }
    const sample = result.current;
    if (reviewClosed) {
      message =
        "Review closed while you were away. Open review again to inspect the current specification.";
      reviewClosed = false;
    }
    const retained = result.receipts.find(
      (r) => r.requestId === pending?.input.number,
    );
    // A number alone cannot distinguish a conflicting invocation. A retained
    // retry verifies the original fingerprint without dispatch or private detail.
    if (pending && retained && !reply) {
      const retry = bridge()[pending.op];
      reply = await retry(pending.input).catch(() => null);
      if (!current(id)) return;
    }
    const receipt =
      reply?.receipt?.requestId === retained?.requestId ? retained : undefined;
    const applied =
      receipt?.outcome === "accepted" && receipt.version === result.version;
    if (pending) {
      const action = pending.action;
      if (!receipt)
        message =
          "Outcome unavailable. Check the current decisions before taking another action.";
      else if (receipt.version !== result.version)
        message = "The sample changed. Check the current decisions.";
      else if (
        reply?.receipt?.requestId === receipt.requestId &&
        section === "Discovery"
      )
        detail = reply.detail;
      if (detail?.kind === "blocked") message = detail.nextAction;
      else if (receipt && !applied)
        message = "Change blocked. Check the current decisions.";
      else if (applied) {
        if (action.type === "answer") {
          message = "Answer recorded.";
          if (action.answer.kind === "text")
            recordedText[action.questionId] = action.answer.text;
        }
        if (action.type === "cancel")
          message = "Sample cancelled. Unsent edits discarded.";
        if (action.type === "draft")
          message = "Draft prepared. Open review to inspect it.";
        if (!detail && (action.type === "review" || action.type === "discuss"))
          message = "Detail unavailable. Open it again.";
      }
      pending = undefined;
    }
    if (
      !sample ||
      (result.version !== version &&
        (!applied || result.version !== version + 1))
    )
      recordedText = {};
    for (const key of Object.keys(recordedText))
      if (
        !sample?.steps.some(
          (step) => step.question.id === key && step.status === "answered",
        )
      )
        delete recordedText[key];
    if (!editor || !matches(editor, sample) || version !== result.version) {
      if (!applied && (editor?.choice || editor?.text))
        message = "Decisions changed. Unconfirmed edits were discarded.";
      editor = sample ? openEditor(sample) : undefined;
      caret = undefined;
    }
    version = result.version;
    projection = result;
    await tick();
    if (!current(id)) return;
    const saved = caret;
    caret = undefined;
    const target =
      (saved && document.getElementById(saved.id)) ??
      document.getElementById("discussion-heading") ??
      document.getElementById("work-heading") ??
      heading;
    target?.focus();
    if (saved && target instanceof HTMLTextAreaElement)
      target.setSelectionRange(saved.start, saved.end, saved.direction);
  }
  async function send(action: Intent) {
    if (!projection?.nextNumber || pending || !current(epoch)) return;
    if (action.type === "cancel" && !confirming) {
      confirming = true;
      await tick();
      document.getElementById("keep")?.focus();
      return;
    }
    const {
      current: sample,
      nextNumber: number,
      version: expectedVersion,
    } = projection;
    const { type, ...args } = action;
    const op = type === "start-demo" ? "start" : type;
    const input = {
      number,
      expectedVersion,
      sessionId: sample?.sessionId ?? null,
      expectedRevision: sample?.revision ?? null,
      args,
    };
    pending = { op, input, action };
    hide();
    const id = epoch;
    const invoke = bridge()[op];
    const reply = await invoke(input).catch(() => null);
    if (current(id)) await read(reply);
  }
  async function changeSection(next: Section) {
    confirming = false;
    section = next;
    detail = undefined;
    message = "";
    await tick();
    heading?.focus();
  }
  onMount(() => {
    const ready = () => void read();
    const visibility = () => (document.hidden ? hide() : ready());
    window.addEventListener("factory-ready", ready);
    window.addEventListener("factory-hide", hide);
    document.addEventListener("visibilitychange", visibility);
    ready();
    return () => {
      window.removeEventListener("factory-ready", ready);
      window.removeEventListener("factory-hide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  });
</script>

<svelte:head><title>Factory Control Room</title></svelte:head>
<svelte:window onblur={hide} onfocus={() => void read()} />
<button class="skip" onclick={() => document.getElementById("main")?.focus()}>
  Skip to content
</button>
<Header connected {section} {changeSection} />
<div class="frame paired" class:discovery={section === "Discovery"}>
  <main id="main" tabindex="-1">
    <h1
      class:spoken={section === "Discovery" && !!projection}
      tabindex="-1"
      bind:this={heading}
    >
      {section}
    </h1>
    <p class="status" role="status">{message}</p>
    {#if !projection}
      <section class="panel details">
        <p>
          Private details are hidden until this window is active and verified.
        </p>
        {#if failed}<p>Couldn’t verify the current sample.</p>
          <button onclick={() => void read()}>Check again</button>{/if}
      </section>
    {:else if confirming}
      <section class="panel details">
        <h2>Discard this sample and all unconfirmed edits?</h2>
        <p>This cannot be undone.</p>
        <div class="choices">
          <button
            class="primary"
            id="keep"
            onclick={() => {
              confirming = false;
              void tick().then(() =>
                document.querySelector<HTMLButtonElement>(".cancel")?.focus(),
              );
            }}
          >
            Keep working
          </button>
          <button onclick={() => void send({ type: "cancel" })}>
            Discard sample
          </button>
        </div>
      </section>
    {:else if section === "Discovery"}
      {#if projection.nextNumber === null}<p class="limited">
          Commands stopped. Inspect the current sample. Close and reopen Factory
          to start empty.
        </p>{/if}
      <DiscoveryWorkspace
        stopped={projection.nextNumber === null}
        desktop
        state={projection}
        {recordedText}
        answerRecorded={message === "Answer recorded."}
        warning=""
        bind:editor
        bind:detail
        announce={(text) => (message = text)}
        send={(action) => void send(action)}
      />
    {:else if section === "Activity"}
      <section class="panel details">
        <h2>This launch</h2>
        {#each projection.activity as item (item.version)}<p>
            Sample · {item.kind}
          </p>{:else}<p>No activity yet.</p>{/each}
      </section>
    {:else if section === "Setup & readiness"}
      <section class="panel details">
        <h2>Packaged desktop simulation</h2>
        <p>
          Local samples are available offline. Live integrations, approval and
          publication are unavailable.
        </p>
      </section>
    {:else}
      <section class="panel details">
        <h2>
          {projection.current ? "A sample is open" : "Explore a sample offline"}
        </h2>
        <p>
          Samples are temporary. Reloading, closing or a crash loses all work.
          There is no idle timeout. Anyone using this unlocked window can read
          or change your sample. Lock your computer or close Factory before
          leaving.
        </p>
        <button class="primary" onclick={() => void changeSection("Discovery")}>
          {projection.current ? "Continue Discovery" : "Open Discovery"}
        </button>
      </section>
    {/if}
  </main>
</div>

<style>
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  .details button {
    min-height: 44px;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    padding: 0.6rem 1rem;
    background: var(--graphite);
    color: var(--paper);
    font: inherit;
    cursor: pointer;
  }
  .details button.primary {
    background: var(--teal);
    color: var(--floor);
    font-weight: 700;
  }
  .details button:hover {
    border-color: var(--focus);
  }
</style>

<script lang="ts">
  import type {
    ControlRoomState,
    Intent,
  } from "../../src/control-room/protocol.js";
  import { tick } from "svelte";
  import type { Step, Detail } from "../../src/control-room/protocol.js";
  import { openEditor, type Editor } from "./editor.js";
  import ExactReview from "./ExactReview.svelte";
  import SafeText from "./SafeText.svelte";
  import ChoiceCard from "./ChoiceCard.svelte";
  let {
    state: projection,
    recordedText,
    answerRecorded,
    send,
    editor = $bindable(),
    detail = $bindable(),
    announce,
    warning,
    desktop = false,
    stopped = false,
  }: {
    stopped?: boolean;
    desktop?: boolean;
    warning: string;
    answerRecorded: boolean;
    state: Pick<ControlRoomState, "current" | "previous">;
    recordedText: Record<string, string>;
    editor: Editor | undefined;
    detail: Detail | undefined;
    announce: (text: string) => void;
    send: (action: Intent) => void;
  } = $props();
  const labels: Record<string, string> = {
    "a-access": "Export access",
    "b-fields": "Included fields",
    "c-empty": "Empty exports",
    "d-name": "File name",
  };
  const draftLabels: Record<string, string> = {
    "a-access": "Who can download",
    "b-fields": "What’s included",
    "c-empty": "When a project is empty",
    "d-name": "Download name",
  };
  const samples = [
    { id: "idea", name: "Sample idea", detail: "Explore a new CSV export" },
    {
      id: "42",
      name: "Sample issue #42",
      detail: "Refine an existing request",
    },
    {
      id: "42@r1",
      name: "Sample issue #42@r1",
      detail: "Already complete · no questions",
    },
  ] as const;
  const sample = $derived(projection.current);
  const step = $derived(
    sample?.steps.find((d) => d.question.id === editor?.step),
  );
  const question = $derived(step?.question);
  const custom = $derived(
    !question?.options.length || editor?.choice === "custom",
  );
  const tentative = $derived(
    custom
      ? editor?.text
      : question?.options.find((o) => o.id === editor?.choice)?.label,
  );
  const dirty = $derived(!!(editor?.text || editor?.choice));
  const bytes = $derived(new TextEncoder().encode(editor?.text ?? "").length);
  const label = (id: string) => labels[id] ?? id;
  function description(item: Step) {
    if (item.waiting.length)
      return (
        (item.status === "reconsider" ? "Reconsider · " : "") +
        "Waiting for " +
        item.waiting.map(label).join(", ")
      );
    return {
      unanswered: "Open",
      answered: "Confirmed",
      deferred: "Deferred",
      reconsider: "Needs reconsideration",
    }[item.status];
  }
  async function navigate(id: string) {
    if (!sample) return;
    if (dirty) {
      announce("Confirm or clear your preview before changing decisions.");
      document.getElementById("clear-preview")?.focus();
      return;
    }
    editor = openEditor(sample, id);
    detail = undefined;
    await tick();
    document.getElementById("work-heading")?.focus();
  }
  function confirmAnswer() {
    if (!question || !editor || !tentative?.trim() || (custom && bytes > 1024))
      return;
    send({
      type: "answer",
      questionId: question.id,
      answer: custom
        ? { kind: "text", text: editor.text }
        : { kind: "option", optionId: editor.choice },
    });
  }
  let idea = $state("");
  let intake = $state("");
  const confirmed = $derived(
    sample?.decisions.filter((d) => d.status === "answered").length ?? 0,
  );
</script>

{#if !sample}
  <section class="entry">
    <div class="scene" aria-hidden="true"></div>
    <div>
      <p class="tag">Discovery · Project export</p>
      <h2>Local examples</h2>
      <p>
        Choose a sample to explore a CSV export. Factory does not analyze real
        ideas or look up live issues.
      </p>
      {#if !desktop}<details>
          <summary>New idea · local preview only</summary>
          <label>
            Your idea (discarded when you leave this view)<textarea
              id="idea-preview"
              bind:value={idea}
              maxlength="1024"
              autocomplete="off"
              spellcheck="false"></textarea>
          </label>
          <button
            type="button"
            disabled={!idea.trim()}
            onclick={() => {
              idea = "";
              intake =
                "Idea discarded locally. No analysis or upload took place.";
            }}
          >
            Finish local preview
          </button>
          <p role="status">{intake}</p>
        </details>
        <details>
          <summary>Refine a real issue</summary>
          <p>You can only work with sample issues here.</p>
        </details>
      {/if}{#if projection.previous}<p role="status">
          Previous sample {projection.previous.outcome}. Start a new sample
          below.
        </p>{/if}
      {#each samples as item (item.id)}
        <button
          type="button"
          disabled={stopped}
          onclick={() => send({ type: "start-demo", fixtureId: item.id })}
        >
          <strong>{item.name}</strong><span>{item.detail}</span><b
            aria-hidden="true"
          >
            →
          </b>
        </button>
      {/each}
    </div>
  </section>
{:else if editor}
  <div class="workspace">
    <a
      class="draft-link"
      href="#draft"
      onclick={(event) => {
        if (desktop) {
          event.preventDefault();
          document.getElementById("draft")?.focus();
        }
      }}
    >
      Live draft ↓
    </a>
    <aside aria-label="Decision progress">
      <p class="tag">{samples.find((s) => s.id === sample?.fixtureId)?.name}</p>
      <h2>Project export</h2>
      {#if sample.decisions.length}
        <p class="progress">
          Decisions <span>{confirmed} / {sample.decisions.length}</span>
        </p>
        <div class="segments" aria-hidden="true">
          {#each sample.decisions as d (d.id)}<i
              class:done={d.status === "answered"}
            ></i>{/each}
        </div>
        {#snippet rail()}
          <ol>
            {#each sample.steps as d (d.question.id)}
              {@const id = d.question.id}
              <li
                aria-current={question?.id === id && detail?.kind !== "review"
                  ? "step"
                  : undefined}
              >
                <button
                  type="button"
                  disabled={(stopped && d.status === "reconsider") ||
                    !!d.waiting.length ||
                    (dirty && d.status === "reconsider")}
                  onclick={() =>
                    d.status === "reconsider"
                      ? send({ type: "refresh", questionId: id })
                      : void navigate(id)}
                >
                  <strong>{label(id)}</strong><small>
                    {d.status === "reconsider" && !d.waiting.length
                      ? "Refresh question"
                      : description(d)}
                  </small>
                </button>
              </li>
            {/each}
          </ol>
        {/snippet}
        <div class="wide">{@render rail()}</div>
        <details class="narrow">
          <summary>Decisions</summary>{@render rail()}
        </details>
      {:else}<p>All decisions made</p>{/if}
      <button
        class="cancel"
        disabled={stopped}
        type="button"
        onclick={() => send({ type: "cancel" })}
      >
        Cancel sample
      </button>
      <div class="scene" aria-hidden="true"></div>
    </aside>
    <section class="question">
      {#if detail?.kind === "review"}
        <button
          type="button"
          onclick={() => void navigate(sample?.nextQuestion?.id ?? "")}
        >
          Back to decisions
        </button>
        <ExactReview review={detail} {sample} />
      {:else if question && step}
        <p class="tag">
          Decision {String(
            sample.decisions.findIndex((d) => d.id === question?.id) + 1,
          ).padStart(2, "0")} of {String(sample.decisions.length).padStart(
            2,
            "0",
          )}
        </p>
        <h2 id="work-heading" tabindex="-1">{question.prompt}</h2>
        <p>{question.reason}</p>
        {#if step.status === "answered" || step.status === "deferred"}
          <p class="notice">
            {description(step)} · <SafeText
              value={recordedText[step.question.id] ??
                step.recorded ??
                "No answer recorded"}
            />
          </p>
          {#if step.impact.length}<p class="limited">
              Reopening clears this answer. You’ll also need to check: {step.impact
                .map(label)
                .join(", ")}.
            </p>{/if}
          <div class="actions">
            <button
              type="button"
              disabled={stopped}
              onclick={() =>
                send({ type: "revisit", questionId: step!.question.id })}
            >
              Revisit decision
            </button>
            <button
              type="button"
              onclick={() => void navigate(sample?.nextQuestion?.id ?? "")}
            >
              Back
            </button>
          </div>
        {:else}
          <fieldset aria-labelledby="work-heading">
            {#if question.options.length}
              <div class="choices">
                {#each question.options as option (option.id)}
                  <ChoiceCard
                    {option}
                    selected={editor.choice === option.id}
                    choose={() => {
                      if (editor) editor.choice = option.id;
                    }}
                    suggested={question.recommendation?.optionId === option.id}
                  />
                {/each}
              </div>
              {#if question.recommendation}<p class="reason">
                  <strong>Why this suggestion?</strong>
                  {question.recommendation.rationale}
                </p>{/if}
              <label class="own">
                <input
                  type="radio"
                  id="choice-custom"
                  name="decision"
                  checked={custom}
                  onchange={() => {
                    if (editor) editor.choice = "custom";
                  }}
                /> Write your own answer
              </label>
            {/if}
            {#if custom}
              <label>
                Your answer<textarea
                  id="custom-answer"
                  bind:value={editor.text}
                  autocomplete="off"
                  spellcheck="false"
                  aria-describedby="answer-limit"></textarea>
              </label>
              <p id="answer-limit" class:limited={bytes > 1024}>
                Use fictional information only. {bytes > 1024
                  ? "Shorten your answer to continue."
                  : ""} ({bytes} / 1,024 bytes)
              </p>
            {/if}
          </fieldset>
          {#if warning}<p class="limited">{warning}</p>{/if}
          {#if dirty}<p class="hint">
              Preview only. Confirm or clear it before deferring or changing
              decisions.
            </p>{/if}
          <div class="actions">
            <button
              type="button"
              class="primary"
              disabled={stopped ||
                !tentative?.trim() ||
                (custom && bytes > 1024)}
              onclick={confirmAnswer}
            >
              Confirm answer →
            </button>
            {#if dirty}<button
                id="clear-preview"
                type="button"
                onclick={() => {
                  if (editor) {
                    editor.text = "";
                    editor.choice = "";
                  }
                  announce("Preview cleared.");
                  void tick().then(() =>
                    document
                      .querySelector<HTMLElement>(
                        'input[name="decision"],#custom-answer',
                      )
                      ?.focus(),
                  );
                }}
              >
                Clear preview
              </button>{/if}
            <button
              type="button"
              disabled={stopped}
              onclick={() =>
                send({ type: "discuss", questionId: step!.question.id })}
            >
              Discuss
            </button>
            <button
              type="button"
              disabled={stopped || dirty}
              onclick={() =>
                send({ type: "defer", questionId: step!.question.id })}
            >
              Defer
            </button>
          </div>
          {#if detail?.kind === "discussion"}
            <section class="notice">
              <h3 tabindex="-1" id="discussion-heading">Decision context</h3>
              <p>
                {question.reason}
                {question.recommendation?.rationale ??
                  "Use your own words to define the expected behavior."}
              </p>
              {#each detail.evidence as item (item.id)}<p>
                  {item.kind}: {item.statement}
                </p>{/each}
              <p>No answer was recorded.</p>
            </section>
          {/if}
        {/if}
      {:else}
        <p class="tag">Decision summary</p>
        <h2 id="work-heading" tabindex="-1">
          {sample.review === "existing-baseline"
            ? "No questions needed"
            : sample.blockers.length
              ? "Open decisions"
              : "Ready for review"}
        </h2>
        <p>{sample.request}</p>
        {#each sample.blockers as blocker (blocker.code)}<p>
            {blocker.nextAction}
          </p>{/each}
        {#each sample.steps as item (item.question.id)}
          <div class="decision-row">
            <div>
              <strong>{label(item.question.id)}</strong>
              <div>
                <SafeText
                  value={recordedText[item.question.id] ??
                    item.recorded ??
                    description(item)}
                />
              </div>
            </div>
            {#if !item.waiting.length}
              {@const action =
                item.status === "reconsider" ? "Refresh" : "Review"}
              <button
                type="button"
                disabled={stopped && item.status === "reconsider"}
                aria-label={action + " " + label(item.question.id)}
                onclick={() =>
                  item.status === "reconsider"
                    ? send({ type: "refresh", questionId: item.question.id })
                    : void navigate(item.question.id)}
              >
                {action}
              </button>
            {/if}
          </div>
        {/each}
        {#if !sample.steps.length}<p>
            This sample issue is complete. You can review it now.
          </p>{/if}
      {/if}
      {#if detail?.kind === "blocked"}<p class="limited">
          {detail.nextAction}
        </p>{/if}
      {#if detail?.kind !== "review"}
        <div
          class="actions prepare"
          class:incomplete={sample.blockers.length > 0}
        >
          {#if sample.blockers.length}<p>
              See how the draft looks with questions still open.
            </p>{/if}
          {#if sample.draftRevision !== null || sample.review === "existing-baseline"}
            <button
              type="button"
              class:primary={!sample.blockers.length}
              disabled={stopped || dirty}
              onclick={() => send({ type: "review" })}
            >
              {sample.blockers.length
                ? "Inspect incomplete draft"
                : "Review specification"}
            </button>
          {:else}
            <button
              type="button"
              class:primary={!sample.blockers.length}
              disabled={stopped || dirty}
              onclick={() => send({ type: "draft" })}
            >
              {sample.blockers.length
                ? "Prepare incomplete draft"
                : "Prepare specification"}{#if !sample.blockers.length}<span
                  aria-hidden="true"
                >
                  &nbsp;→
                </span>{/if}
            </button>
          {/if}
        </div>
      {/if}
    </section>
    <section class="draft" id="draft" tabindex="-1">
      <h2>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="21"
          height="21"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
        >
          <path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6" />
        </svg> Live draft
      </h2>
      <p class="outcome">{sample.request}</p>
      {#if tentative && question}
        <div class="preview">
          <strong>Preview · {draftLabels[question.id]}</strong>
          <p><SafeText value={tentative} /></p>
        </div>
      {/if}
      {#if confirmed}
        <h3 class="tag">Confirmed</h3>
        <ul>
          {#each sample.steps.filter((item) => item.recorded) as item (item.question.id)}
            <li>
              <span>{draftLabels[item.question.id]}:</span>
              <SafeText
                value={recordedText[item.question.id] ?? item.recorded ?? ""}
              />
            </li>
          {/each}
        </ul>
        {#if answerRecorded}<p class="saved" aria-hidden="true">
            ✓ Answer recorded
          </p>{/if}
      {:else if sample.steps.length}
        <p class="draft-hint">Confirm an answer to add it to this draft.</p>
      {:else}
        <p class="draft-hint">
          No changes needed. Review the existing specification.
        </p>
      {/if}
    </section>
  </div>
{/if}

<style>
  .entry,
  .workspace {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  h2,
  strong {
    color: var(--paper);
  }
  .entry {
    display: grid;
    grid-template-columns: minmax(12rem, 22rem) minmax(0, 32rem);
    gap: 3rem;
    max-width: 60rem;
    margin: 3rem auto;
    padding: 1rem;
  }
  .scene {
    background: url("../art/factory-at-dusk.svg") center bottom/contain
      no-repeat;
    aspect-ratio: 300/247;
    align-self: end;
  }
  .entry h2,
  .question h2 {
    font-size: clamp(1.75rem, 2.55vw, 2.75rem);
    line-height: 1.14;
    letter-spacing: -0.04em;
    margin: 0.8rem 0;
  }
  button {
    font: inherit;
    color: var(--paper);
    border: 1px solid #465957;
    border-radius: 0.7rem;
    background: var(--panel);
    padding: 0.85rem 1rem;
    cursor: pointer;
    min-height: 44px;
  }
  .entry button {
    display: grid;
    width: 100%;
    text-align: left;
    margin-top: 1rem;
    grid-template-columns: 1fr auto;
  }
  .entry button span {
    grid-row: 2;
    font-size: 0.88rem;
    color: var(--muted);
  }
  .entry b {
    grid-column: 2;
    grid-row: 1/3;
    align-self: center;
    color: var(--teal);
    font-size: 1.5rem;
  }
  button:hover {
    border-color: var(--teal);
    background: #203c39;
  }
  .workspace {
    display: grid;
    grid-template-columns: clamp(13rem, 19vw, 18rem) minmax(0, 1fr) clamp(
        16rem,
        21vw,
        21rem
      );
    gap: clamp(1.4rem, 3vw, 4rem);
    padding-right: 3vw;
    min-height: calc(100svh - 8rem);
  }
  aside {
    display: flex;
    flex-direction: column;
    background: #151e1f;
    border-right: 1px solid #2b3637;
    padding: 2.2rem 1.4rem 0;
  }
  .tag,
  .progress {
    font:
      500 0.75rem/1.5 "Plex Mono",
      monospace;
    text-transform: uppercase;
    letter-spacing: 0.09em;
  }
  .tag {
    color: var(--amber);
  }
  aside h2 {
    font-size: 1.35rem;
    margin: 0.5rem 0 1.5rem;
  }
  .progress,
  .segments {
    display: flex;
    justify-content: space-between;
    gap: 0.3rem;
  }
  .progress span,
  .saved,
  .draft svg,
  .reason strong {
    color: var(--teal);
  }
  .segments i {
    height: 0.28rem;
    background: #344445;
    flex: 1;
    border-radius: 0.2rem;
  }
  .segments {
    margin: 0.6rem 0 1.6rem;
  }
  .segments .done {
    background: var(--teal);
  }
  ol {
    list-style: none;
    margin: 0 -0.55rem 1rem;
    padding: 0;
  }
  ol li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    border-radius: 0.5rem;
    padding: 0;
    font-size: 0.95rem;
    font-weight: 650;
  }

  li[aria-current] {
    background: #213c39;
    color: var(--teal);
  }

  .cancel {
    margin-bottom: 1.5rem;
    font-size: 0.86rem;
    background: transparent;
  }
  aside .scene {
    width: calc(100% + 2.8rem);
    margin: auto -1.4rem 0;
  }
  .question {
    container-type: inline-size;
    padding-top: 3.4rem;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
    margin: 2rem 0 1.2rem;
  }
  .reason {
    font-size: 0.92rem;
  }
  .notice {
    font-size: 0.86rem;
    border-top: 1px solid #354243;
    padding-top: 1.25rem;
    margin-top: 2rem;
  }
  .draft {
    background: linear-gradient(150deg, #1e292a, #161e20);
    padding: 1.35rem;
    border: 1px solid #354344;
    border-radius: 1rem;
    align-self: start;
    margin-top: 3rem;
  }
  .draft h2 {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .draft .outcome {
    margin: 1rem 0;
    color: var(--paper);
  }
  .draft .tag {
    border-top: 1px solid #354344;
    padding-top: 1rem;
    color: var(--teal);
  }
  .draft ul {
    list-style: disc;
    padding-left: 1.15rem;
  }
  .draft li {
    display: list-item;
    margin-top: 0.8rem;
  }
  .draft li::marker {
    color: var(--teal);
  }
  .draft li span {
    color: var(--paper);
    font-weight: 700;
  }
  .preview {
    margin: 1rem 0;
    padding: 0.75rem;
    border-left: 2px solid var(--amber);
    background: #292923;
  }
  .preview strong {
    color: var(--amber);
  }
  .saved,
  .draft-hint {
    font-size: 0.88rem;
    margin-top: 1rem;
  }
  @container (max-width:32rem) {
    .choices {
      grid-template-columns: 1fr;
    }
  }
  .draft-link {
    display: none;
    color: var(--teal);
  }
  @media (max-width: 1110px) {
    .workspace {
      grid-template-columns: 14rem minmax(0, 1fr);
      grid-template-rows: auto 1fr;
    }
    aside {
      grid-row: 1/3;
    }
    .draft {
      margin: 0 0 2rem;
    }
  }
  @media (max-width: 850px) {
    .workspace,
    .entry {
      display: block;
      padding: 0 5%;
      width: 100%;
      margin: 1rem auto;
      min-height: 0;
    }
    .draft-link {
      display: inline-block;
      padding: 0.5rem 0;
    }
    .scene,
    .wide,
    .segments,
    aside h2 {
      display: none;
    }
    aside {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      background: none;
      padding: 0 0 0.8rem;
      border: 0;
      border-bottom: 1px solid #364243;
    }
    .cancel {
      grid-area: 1/2/3;
      margin: 0;
      padding: 0.4rem 0.65rem;
    }
    .progress {
      justify-content: start;
    }
    .question {
      padding: 1.5rem 0;
    }
    .choices {
      margin: 1.3rem 0;
    }
    .notice {
      margin-top: 1rem;
      padding-top: 0.8rem;
    }
  }
  @media (max-width: 650px) {
    .choices {
      grid-template-columns: 1fr;
    }
  }

  .narrow {
    display: none;
  }
  li button:disabled {
    border-color: transparent;
  }
  li button {
    display: grid;
    gap: 0.2rem;
    text-align: left;
    background: transparent;
    border: 1px solid transparent;
    padding: 0.65rem;
    width: 100%;
  }
  li[aria-current] strong {
    color: var(--teal);
  }
  small {
    color: var(--muted);
    font-weight: 500;
  }
  fieldset {
    padding: 0;
    border: 0;
    margin: 0;
    min-width: 0;
  }
  .own,
  textarea,
  details,
  .actions {
    margin-top: 1rem;
  }
  label,
  summary {
    display: block;
    cursor: pointer;
    padding: 0.55rem 0;
  }
  summary {
    display: list-item;
    color: var(--teal);
  }
  textarea {
    display: block;
    resize: vertical;
    background: #1b2627;
    border: 1px solid #6a8584;
    border-radius: 0.6rem;
    color: var(--paper);
    font: inherit;
    width: 100%;
    min-height: 6rem;
    padding: 0.75rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .decision-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.65rem 0;
  }
  .decision-row > div {
    flex: 1 1 9rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .decision-row button {
    margin-left: auto;
    padding: 0.5rem 1rem;
  }
  .prepare {
    justify-content: flex-end;
    border-top: 1px solid var(--line);
    padding-top: 2rem;
  }
  .prepare.incomplete {
    align-items: center;
    justify-content: space-between;
    margin-top: 2rem;
    padding-top: 1.5rem;
  }
  .prepare.incomplete p {
    flex: 1 1 13rem;
    font-size: 0.9rem;
    margin: 0;
  }
  .prepare.incomplete button:enabled {
    background: transparent;
    color: var(--teal);
    border-color: var(--teal);
  }
  .prepare.incomplete button:enabled:hover {
    background: #203c39;
  }
  button.primary {
    background: var(--teal);
    color: #0e2423;
    font-weight: 800;
  }
  button:disabled {
    cursor: not-allowed;
    color: #b1bfbc;
    background: transparent;
    border-color: #475554;
  }
  :is(button, summary, textarea, input, a):focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 3px;
  }
  .question {
    min-width: 0;
    padding-bottom: 2rem;
  }
  .question p {
    margin-bottom: 0.6rem;
  }
  .draft {
    min-width: 0;
  }
  @media (max-width: 850px) {
    .narrow {
      display: block;
      grid-column: 1/-1;
    }
    .cancel {
      align-self: start;
    }
    .narrow ol {
      margin: 0;
    }
    .question {
      padding-bottom: 1rem;
    }
  }
  @media (forced-colors: active) {
    button:disabled {
      color: GrayText;
    }
    li[aria-current] {
      outline: 2px solid Highlight;
    }
  }
</style>

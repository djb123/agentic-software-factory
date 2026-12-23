<script lang="ts">
  import type { Review, Sample } from "../../src/control-room/protocol.js";
  import SafeText from "./SafeText.svelte";
  let { review, sample }: { review: Review; sample: Sample } = $props();
  const origin = $derived(sample.expected.origin);
</script>

<p class="limited">
  Local simulation · {review.operation === "verify"
    ? "Existing issue · no changes"
    : review.operation === "create"
      ? "Proposed new issue"
      : "Proposed issue update"}
</p>
<h2 id="work-heading" tabindex="-1">
  {review.displaySequence === null
    ? "Incomplete draft"
    : "Review specification"}
</h2>
<p>Review only. Nothing will be approved, published or run.</p>
{#if review.displaySequence === null}
  <p class="limited">
    Go back to decisions, answer the remaining questions and prepare a new
    draft.
  </p>
  <ul>
    {#each sample.steps.filter((item) => item.status !== "answered") as item (item.question.id)}
      <li>{item.question.prompt}</li>
    {/each}
  </ul>
{/if}
<section aria-label="Specification overview">
  <h3>Outcome</h3>
  <p><SafeText value={review.content.outcome} /></p>
  <h3>Scope</h3>
  <ul>
    {#each review.content.scope as item (item.id)}<li>
        <SafeText value={item.statement} />
      </li>{:else}<li>None specified.</li>{/each}
  </ul>
  <h3>Exclusions</h3>
  <ul>
    {#each review.content.exclusions as item, index (index)}<li>
        <SafeText value={item} />
      </li>{:else}<li>None specified.</li>{/each}
  </ul>
  <h3>Acceptance criteria</h3>
  <ul>
    {#each review.content.criteria as item (item.id)}
      <li>
        {#if review.provisional.includes(item.id)}<strong>
            Needs a decision:&nbsp;
          </strong>{/if}<SafeText value={item.statement} />
      </li>
    {/each}
  </ul>
</section>
<details>
  <summary>View exact specification</summary>
  <p>
    {sample.expected.targetId} · {origin.kind === "issue"
      ? "Issue #" + origin.source.id + " @ " + origin.source.revision
      : "Idea " + origin.request.id + " @ " + origin.request.version} · Session revision
    {sample.revision}
  </p>
  <h3>Title</h3>
  <p><SafeText value={review.issue.title} /></p>
  <h3>Serialized body</h3>
  <p>
    Controls and direction marks appear as <code>&lt;U+XXXX&gt;</code>. Literal
    &lt; is doubled. Line breaks and JSON escapes are preserved.
  </p>
  <pre><SafeText value={review.issue.body} body /></pre>
  {#each ["scope", "criteria"] as field (field)}
    {@const scope = field === "scope"}
    {@const changes = scope ? review.scopeChanges : review.criterionChanges}
    {@const before = scope ? review.previous?.scope : review.previous?.criteria}
    {@const after = scope ? review.content.scope : review.content.criteria}
    <h3>
      {scope ? "Scope" : "Acceptance criteria"} · {review.previous
        ? "against baseline"
        : "new issue"}
    </h3>
    {#each Object.entries(changes) as [kind, ids] (kind)}
      {#each ids as id (id)}
        <p>
          <strong>{id} · {kind}</strong><br />
          {#if kind === "changed" || kind === "retired"}<SafeText
              value={before?.find((row) => row.id === id)?.statement ?? ""}
            />{/if}
          {#if kind === "changed"}
            →
          {/if}
          {#if kind !== "retired"}<SafeText
              value={after.find((row) => row.id === id)?.statement ?? ""}
            />{/if}
        </p>
      {/each}
    {/each}
  {/each}
  <h3>Evidence and assumptions</h3>
  {#each review.evidence as item (item.id)}<p>
      {item.kind}: <SafeText value={item.statement} />
    </p>{/each}
</details>

<style>
  section,
  details {
    overflow-wrap: anywhere;
  }
  ul {
    padding-left: 1.3rem;
    list-style: disc;
  }
  li {
    margin: 0.5rem 0;
  }
  details {
    margin-top: 1.5rem;
    border-top: 1px solid var(--line);
  }
  summary {
    display: list-item;
    cursor: pointer;
    color: var(--teal);
    font-weight: 700;
    padding: 1rem 0;
  }
  summary:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 3px;
  }
  h2,
  h3,
  strong {
    color: var(--paper);
  }
  h2 {
    font-size: clamp(1.6rem, 3vw, 2.5rem);
    line-height: 1.2;
  }
  h3 {
    margin: 1.5rem 0 0.4rem;
  }
  p {
    margin: 0.65rem 0;
  }
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: 0.7rem;
    background: var(--panel);
    font:
      500 0.88rem/1.55 "Plex Mono",
      monospace;
    color: var(--paper);
  }
</style>

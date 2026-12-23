<script lang="ts">
  import type { Review, Sample } from "../../src/control-room/protocol.js";
  import SafeText from "./SafeText.svelte";
  let { review, sample }: { review: Review; sample: Sample } = $props();
  const origin = $derived(sample.expected.origin);
</script>

<p class="limited">
  Local simulation · {review.operation === "verify"
    ? "Unchanged baseline"
    : review.operation === "create"
      ? "Proposed new issue"
      : "Proposed issue update"}
</p>
<h2 id="work-heading" tabindex="-1">
  {review.displaySequence === null ? "Incomplete draft" : "Exact specification"}
</h2>
<p>
  {sample.expected.targetId} · {origin.kind === "issue"
    ? "Issue #" + origin.source.id + " @ " + origin.source.revision
    : "Idea " + origin.request.id + " @ " + origin.request.version} · Session revision
  {sample.revision}
</p>
<p>Review only. No approval, publication or execution is authorized.</p>
{#if review.displaySequence === null}
  <p class="limited">
    Not eligible for approval. Resolve the open decisions and prepare a new
    draft.
  </p>
  <ul>
    {#each sample.steps.filter((item) => item.status !== "answered") as item (item.question.id)}
      <li>{item.question.prompt} · {item.status}</li>
    {/each}
  </ul>
  {#if review.provisional.length}<p>
      Provisional criteria: {review.provisional.join(", ")}
    </p>{/if}
{/if}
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

<style>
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

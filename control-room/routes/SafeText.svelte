<script lang="ts">
  import { safeBody, safeInline } from "../../src/discovery/display.js";
  let { value, body = false }: { value: string; body?: boolean } = $props();
  const parts = $derived(
    (body ? safeBody(value) : safeInline(value)).split(
      /(<<(?:U\+[0-9A-F]{4,6}>)?|<U\+[0-9A-F]{4,6}>)/giu,
    ),
  );
</script>

{#each parts as part, index (index)}{#if index % 2 && part !== "<<"}<span
      aria-hidden="true"
    >
      {part}
    </span><span class="spoken">
      {part.startsWith("<<") ? "literal marker" : "control"}
      {part.replace(/[<>]/gu, "")}
    </span>{:else}{part}{/if}{/each}

<style>
  .spoken {
    user-select: none;
  }
</style>

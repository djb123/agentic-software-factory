<script module lang="ts">
  const sections = [
    "Control Room",
    "Discovery",
    "Activity",
    "Setup & readiness",
  ] as const;
  export type Section = (typeof sections)[number];
</script>

<script lang="ts">
  let {
    section,
    connected,
    changeSection,
  }: {
    section: Section;
    connected: boolean;
    changeSection: (item: Section) => void;
  } = $props();
</script>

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

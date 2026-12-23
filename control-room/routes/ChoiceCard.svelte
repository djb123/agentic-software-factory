<script lang="ts">
  let {
    option,
    selected,
    choose,
    suggested,
  }: {
    option: { id: string; label: string; tradeoff: string };
    suggested: boolean;
    selected: boolean;
    choose: () => void;
  } = $props();
</script>

<label class:selected>
  <input
    id={"choice-" + option.id}
    name="decision"
    type="radio"
    checked={selected}
    onchange={choose}
  />
  <span class="image" aria-hidden="true" data-art={option.id}></span>
  <span>
    {#if suggested}<span class="badge">Suggested</span>{/if}
    <strong>{option.label}</strong>
    <span class="trade">{option.tradeoff}</span>
  </span>
</label>

<style>
  label {
    display: block;
    cursor: pointer;
    position: relative;
    border: 1px solid #364447;
    border-radius: 1rem;
    padding: 2.1rem 1.2rem 1.4rem;
    background: linear-gradient(145deg, #202c2d, #192123);
    box-shadow:
      inset 0 1px #ffffff09,
      0 6px 18px #0002;
  }
  .badge {
    position: absolute;
    right: 0.85rem;
    top: 0.8rem;
    background: #23423d;
    color: #91ecda;
    border-radius: 0.4rem;
    padding: 0.22rem 0.5rem;
    font-size: 0.74rem;
    font-weight: 750;
  }
  strong {
    font-size: 1.2rem;
    line-height: 1.25;
    color: var(--paper);
    margin: 0.65rem 0 0.4rem;
    letter-spacing: -0.025em;
  }
  .trade {
    font-size: 0.94rem;
    line-height: 1.5;
  }
  .image,
  strong,
  .trade {
    display: block;
  }
  .image {
    background: center/contain no-repeat;
  }
  [data-art="owners"] {
    background-image: url("../art/owners.svg");
  }
  [data-art="members"] {
    background-image: url("../art/members.svg");
  }
  [data-art="summary"] {
    background-image: url("../art/summary.svg");
  }
  [data-art="totals"] {
    background-image: url("../art/totals.svg");
  }
  .image:where(
    [data-art="owners"],
    [data-art="members"],
    [data-art="summary"],
    [data-art="totals"]
  ) {
    height: clamp(8rem, 12vw, 12rem);
  }
  @container (max-width:32rem) {
    label {
      display: flex;
      align-items: center;
      padding: 1rem;
      gap: 0.8rem;
    }
    .image {
      flex: 0 0 29%;
      height: 6rem;
    }
    .badge {
      position: static;
      display: inline-block;
      font-size: 0.67rem;
    }
    strong {
      font-size: 1rem;
      margin: 0.2rem 0;
    }
    .trade {
      font-size: 0.84rem;
    }
  }
  input {
    position: absolute;
    top: 0.9rem;
    left: 0.9rem;
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--teal);
  }
  label:hover {
    border-color: #81a49f;
  }
  label.selected {
    border-color: var(--teal);
  }
  label.selected {
    background: #1b3531;
    box-shadow: inset 0 0 0 1px var(--teal);
  }
  label:focus-within {
    outline: 3px solid var(--amber);
    outline-offset: 4px;
  }
  @container (max-width:32rem) {
    input {
      position: static;
      flex-shrink: 0;
    }
    .image {
      flex-basis: 23%;
    }
    label {
      gap: 0.5rem;
      padding: 0.8rem;
    }
  }
  @media (forced-colors: active) {
    label:focus-within,
    label.selected {
      outline: 2px solid Highlight;
    }
  }
</style>

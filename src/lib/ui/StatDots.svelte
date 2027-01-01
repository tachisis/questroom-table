<!--
@component
A stat of 1–10 as dots: 1–3 red, 4–6 mid, 7–10 high.

**Use for:** showing or setting a stat of an NPC or a character.

**Not for:** a count of things (CountBadge).
-->

<script lang="ts" module>
  export function getStatTone(value: number): 'low' | 'mid' | 'high' {
    return value <= 3 ? 'low' : value <= 6 ? 'mid' : 'high'
  }
</script>

<script lang="ts">
  // Ten dots of an NPC or character stat (sleep, hunger, physical, mental). With onselect the dots are buttons
  // and report the clicked value; without it the scale is read-only.
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = {
    value: number
    /** stat name for screen readers */
    label: string
    size?: 'medium' | 'small'
    disabled?: boolean
    onselect?: (value: number) => void
  } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'role' | 'onselect'>

  let { value, label, size = 'medium', disabled = false, onselect, ...rest }: Props = $props()
  const tone = $derived(getStatTone(value))
  const dots = Array.from({ length: 10 }, (_, index) => index + 1)
</script>

{#if onselect}
  <div
    class="stat-dots is-editable"
    data-size={size}
    data-tone={tone}
    data-value={value}
    role="group"
    aria-label="{label}: {value} из 10"
    {...rest}
  >
    {#each dots as dot (dot)}
      <button
        class="stat-dot"
        class:is-filled={dot <= value}
        type="button"
        data-testid="stat-dot"
        data-dot={dot}
        aria-label="{label}: {dot}"
        aria-pressed={dot === value}
        title="{dot} из 10"
        {disabled}
        onclick={() => onselect(dot)}
      ></button>
    {/each}
  </div>
{:else}
  <div
    class="stat-dots"
    data-size={size}
    data-tone={tone}
    data-value={value}
    role="img"
    aria-label="{label}: {value} из 10"
    title="{value} из 10"
    {...rest}
  >
    {#each dots as dot (dot)}
      <i class="stat-dot" class:is-filled={dot <= value}></i>
    {/each}
  </div>
{/if}

<style>
  .stat-dots {
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 12px));
    justify-content: space-between;
    gap: 2px;
  }

  .stat-dots[data-size='small'] {
    grid-template-columns: repeat(10, minmax(0, 10px));
  }

  .stat-dot {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    display: block;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .stat-dots[data-tone='low'] {
    .stat-dot.is-filled {
      background: var(--red);
      box-shadow: 0 0 5px color-mix(in srgb, var(--red) 60%, transparent);
    }
  }

  .stat-dots[data-tone='mid'] {
    .stat-dot.is-filled {
      background: var(--stat-mid);
      box-shadow: 0 0 5px color-mix(in srgb, var(--stat-mid) 50%, transparent);
    }
  }

  .stat-dots[data-tone='high'] {
    .stat-dot.is-filled {
      background: var(--stat-high);
      box-shadow: 0 0 5px color-mix(in srgb, var(--stat-high) 50%, transparent);
    }
  }

  .stat-dots.is-editable {
    .stat-dot {
      cursor: pointer;
      transition:
        transform 0.15s,
        box-shadow 0.15s;
    }

    /* the hit area is taller than the dot */
    .stat-dot::after {
      position: absolute;
      inset: -8px -1px;
      content: '';
    }

    .stat-dot:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    .stat-dot:disabled {
      cursor: default;
    }
  }

  @media (hover: hover) {
    .stat-dots.is-editable {
      .stat-dot:hover:not(:disabled) {
        box-shadow:
          inset 0 0 0 1px var(--cyan),
          0 0 6px color-mix(in srgb, var(--cyan) 60%, transparent);
        transform: scale(1.35);
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .stat-dots.is-editable {
      .stat-dot {
        transition: none;
      }
    }
  }
</style>

<!--
@component
Four neon corner brackets around the parent, which must be `position: relative`. red is for the logo, red-dim for the roll result, cyan for the waiting screen. `flicker` makes the corners blink now and then.

**Use for:** framing a special element of the scene.

**Not for:** loading (CornerLoader); an ordinary block or window (DialogPanel).
-->

<script lang="ts">
  type Props = {
    tone?: 'red' | 'red-dim' | 'cyan'
    /** bracket side and line width, px */
    size?: number
    thickness?: number
    /** glow radius, px; 0 turns it off */
    glow?: number
    flicker?: boolean
  }

  let { tone = 'red', size = 16, thickness = 3, glow = 6, flicker = false }: Props = $props()
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
</script>

{#each corners as corner (corner)}
  <span
    class="corner-frame is-{corner}"
    class:is-flickering={flicker}
    data-tone={tone}
    style:--corner-size="{size}px"
    style:--corner-thickness="{thickness}px"
    style:--corner-glow="{glow}px"
    aria-hidden="true"
  ></span>
{/each}

<style>
  .corner-frame {
    position: absolute;
    width: var(--corner-size);
    height: var(--corner-size);
    border: 0 solid var(--red);
    filter: drop-shadow(0 0 var(--corner-glow) var(--red));
    pointer-events: none;
  }

  .corner-frame[data-tone='red-dim'] {
    border-color: var(--red-mid);
    filter: drop-shadow(0 0 var(--corner-glow) color-mix(in srgb, var(--red-glow) 65%, transparent));
  }

  .corner-frame[data-tone='cyan'] {
    border-color: var(--cyan);
    opacity: 0.7;
    filter: none;
  }

  .corner-frame.is-top-left {
    top: 0;
    left: 0;
    border-top-width: var(--corner-thickness);
    border-left-width: var(--corner-thickness);
  }

  .corner-frame.is-top-right {
    top: 0;
    right: 0;
    border-top-width: var(--corner-thickness);
    border-right-width: var(--corner-thickness);
  }

  .corner-frame.is-bottom-left {
    bottom: 0;
    left: 0;
    border-bottom-width: var(--corner-thickness);
    border-left-width: var(--corner-thickness);
  }

  .corner-frame.is-bottom-right {
    right: 0;
    bottom: 0;
    border-right-width: var(--corner-thickness);
    border-bottom-width: var(--corner-thickness);
  }

  .corner-frame.is-flickering {
    animation: corner-frame-flicker 7s linear infinite;
  }

  @keyframes corner-frame-flicker {
    0%,
    30%,
    32.5%,
    34%,
    71%,
    73%,
    100% {
      opacity: 1;
    }

    31%,
    33% {
      opacity: 0.25;
    }

    72% {
      opacity: 0.35;
    }
  }
</style>

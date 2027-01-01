<!--
@component
Four corners of a square light up in turn, clockwise, with a line of text below.

**Use for:** a list or a screen is loading. The site has no skeletons.

**Not for:** a button that waits for its own action (PrimaryButton `loading`, SaveButton); no network (ConnectionWait).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = { children: Snippet } & Omit<HTMLAttributes<HTMLDivElement>, 'class'>

  let { children, ...rest }: Props = $props()
</script>

<div class="corner-loader" role="status" {...rest}>
  <span class="corner-loader-square" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <span>{@render children()}</span>
</div>

<style>
  .corner-loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    color: var(--text-2);
    font: 400 14px/1.45 var(--font-text);
    text-align: center;
  }

  .corner-loader-square {
    position: relative;
    width: 64px;
    height: 64px;

    i {
      position: absolute;
      width: 20px;
      height: 20px;
      border: 0 solid var(--cyan);
      opacity: 0.22;
      animation: corner-loader-light 2s linear infinite;
    }

    i:nth-child(1) {
      top: 0;
      left: 0;
      border-width: 3px 0 0 3px;
    }

    i:nth-child(2) {
      top: 0;
      right: 0;
      border-width: 3px 3px 0 0;
      animation-delay: 0.5s;
    }

    i:nth-child(3) {
      right: 0;
      bottom: 0;
      border-width: 0 3px 3px 0;
      animation-delay: 1s;
    }

    i:nth-child(4) {
      bottom: 0;
      left: 0;
      border-width: 0 0 3px 3px;
      animation-delay: 1.5s;
    }
  }

  @keyframes corner-loader-light {
    0%,
    45%,
    100% {
      opacity: 0.22;
      filter: none;
    }

    12%,
    28% {
      opacity: 1;
      filter: drop-shadow(0 0 6px var(--cyan));
    }
  }

  /* The text already says that something is loading */
  @media (prefers-reduced-motion: reduce) {
    .corner-loader-square {
      i {
        opacity: 0.9;
        animation: none;
      }
    }
  }
</style>

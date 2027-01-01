<!--
@component
A row that scrolls sideways and shows it: an arrow stands at every edge that hides more. Usually the children are the content. A field that scrolls by itself is passed as `field` (null until it is mounted) together with its text in `content`: its inner width has no events of its own.

**Use for:** a row that may not fit: portraits, photos, tokens.

**Not for:** content that can wrap to the next line (PillList).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  interface Props {
    field?: HTMLElement | null
    content?: string
    children?: Snippet
  }

  let { field, content, children }: Props = $props()

  // Part of the visible width: something already seen stays on the screen
  const SCROLL_PART = 0.8

  let view = $state<HTMLElement>()
  let track = $state<HTMLElement>()
  let hasMoreLeft = $state(false)
  let hasMoreRight = $state(false)
  const scroller = $derived(field === undefined ? view : field)

  function measure() {
    if (!scroller) return
    const { scrollLeft, scrollWidth, clientWidth } = scroller
    hasMoreLeft = scrollLeft > 1
    // The width is rounded, the position is not
    hasMoreRight = scrollWidth - clientWidth - scrollLeft > 1
  }

  $effect(() => {
    const element = scroller
    if (!element) return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (track) observer.observe(track)
    element.addEventListener('scroll', measure, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', measure)
    }
  })

  $effect(() => {
    void content
    measure()
  })

  function scrollTo(direction: 1 | -1) {
    if (!scroller) return
    const isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollBy({
      left: direction * scroller.clientWidth * SCROLL_PART,
      behavior: isMotionReduced ? 'auto' : 'smooth',
    })
  }
</script>

<!-- For the mouse and the finger: with the keyboard the row follows the focus. The press must not take the focus. -->
{#snippet arrow(direction: 1 | -1)}
  <button
    type="button"
    class="horizontal-scroller-arrow"
    class:is-left={direction < 0}
    aria-hidden="true"
    tabindex="-1"
    data-testid="scroll-{direction < 0 ? 'left' : 'right'}"
    onmousedown={(event) => event.preventDefault()}
    onclick={() => scrollTo(direction)}
  >
    <Icon name={direction < 0 ? 'left' : 'right'} />
  </button>
{/snippet}

<div class="horizontal-scroller" data-testid="horizontal-scroller">
  {#if field === undefined}
    <div class="horizontal-scroller-view" bind:this={view}>
      <div class="horizontal-scroller-track" bind:this={track}>{@render children?.()}</div>
    </div>
  {:else}
    {@render children?.()}
  {/if}
  {#if hasMoreLeft}{@render arrow(-1)}{/if}
  {#if hasMoreRight}{@render arrow(1)}{/if}
</div>

<style>
  .horizontal-scroller {
    position: relative;
    min-width: 0;
    display: flex;
    align-items: center;
  }

  .horizontal-scroller-view {
    min-width: 0;
    flex: 1;
    overflow: auto hidden;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .horizontal-scroller-track {
    width: max-content;
    min-width: 100%;
  }

  .horizontal-scroller-arrow {
    position: absolute;
    z-index: 1;
    top: 0;
    right: 0;
    bottom: 0;
    width: 44px;
    display: grid;
    place-items: center end;
    padding: 0 4px;
    border: 0;
    background: linear-gradient(to left, var(--bg) 45%, transparent);
    color: var(--cyan-text);
    cursor: pointer;

    :global(.icon) {
      width: 20px;
      height: 20px;
      stroke-width: 2.4;
    }
  }

  .horizontal-scroller-arrow.is-left {
    right: auto;
    left: 0;
    place-items: center start;
    background: linear-gradient(to right, var(--bg) 45%, transparent);
  }

  @media (hover: hover) {
    .horizontal-scroller-arrow:hover {
      color: var(--text-strong);
    }
  }
</style>

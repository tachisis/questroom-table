<script lang="ts">
  // Multi-line field for notes, biography and secrets. Sizes: medium (72 px and up), tall (132 px and up),
  // article (320 px and up, larger text for long reading),
  // fill, which takes the free height of a flex column and scrolls inside,
  // and message: a rounded line of a chat, 44 px, that grows with the text up to five lines.
  import type { HTMLTextareaAttributes } from 'svelte/elements'

  type Props = {
    value?: string | null
    size?: 'medium' | 'tall' | 'article' | 'fill' | 'message'
    // The field itself, for focus
    element?: HTMLTextAreaElement
  } & Omit<HTMLTextareaAttributes, 'class' | 'value'>

  let { value = $bindable(''), size = 'medium', element = $bindable(), ...rest }: Props = $props()

  $effect(() => {
    void value
    const parent = element?.parentElement
    if (size !== 'message' || !element || !parent) return
    // The parent keeps its height while the text is measured: otherwise what is scrolled above it would jump
    const { minHeight } = parent.style
    parent.style.minHeight = `${parent.offsetHeight}px`
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
    parent.style.minHeight = minHeight
  })
</script>

<textarea
  class="text-area"
  data-size={size}
  rows={size === 'message' ? 1 : undefined}
  bind:this={element}
  bind:value
  {...rest}></textarea>

<style>
  .text-area {
    width: 100%;
    min-height: 72px;
    margin: 0;
    padding: 12px;
    border: 0;
    border-radius: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    font: 400 13px/1.45 var(--font-text);
    white-space: pre-wrap;
    outline: none;
    resize: vertical;
    transition: box-shadow 0.2s;
  }

  .text-area::placeholder {
    color: var(--text-faint);
  }

  .text-area:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
  }

  .text-area:disabled {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--line) 60%, transparent);
    color: var(--text-muted);
  }

  .text-area[data-size='tall'] {
    min-height: 132px;
  }

  .text-area[data-size='article'] {
    min-height: 320px;
    padding: 16px;
    font: 400 15px/1.6 var(--font-text);
  }

  .text-area[data-size='fill'] {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    resize: none;
  }

  .text-area[data-size='message'] {
    height: 44px;
    min-height: 44px;
    max-height: 124px;
    padding: 12px 16px;
    border-radius: var(--radius-phone-input);
    font: 400 14px/20px var(--font-text);
    resize: none;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  /* Safari zooms the page in on a field with smaller text */
  @media (pointer: coarse) {
    .text-area,
    .text-area[data-size='article'],
    .text-area[data-size='message'] {
      font-size: 16px;
    }
  }
</style>

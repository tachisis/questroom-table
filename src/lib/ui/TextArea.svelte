<script lang="ts">
  // Multi-line field for notes, biography and secrets. Sizes: medium (72 px and up), tall (132 px and up)
  // and fill, which takes the free height of a flex column and scrolls inside.
  import type { HTMLTextareaAttributes } from 'svelte/elements'

  type Props = {
    value?: string | null
    size?: 'medium' | 'tall' | 'fill'
  } & Omit<HTMLTextareaAttributes, 'class' | 'value'>

  let { value = $bindable(''), size = 'medium', ...rest }: Props = $props()
</script>

<textarea class="text-area" data-size={size} bind:value {...rest}></textarea>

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

  .text-area[data-size='fill'] {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    resize: none;
  }
</style>

<script lang="ts">
  // A picture that opens large. Until the file is loaded, and if there is none, the frame stays empty.
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon from '../../ui/Icon.svelte'

  type Props = {
    url: string | null
    label: string
    // width : height
    ratio?: string
    // Nothing is cut off: what is on the picture has to be read
    whole?: boolean
    // Players do not see this picture
    concealed?: boolean
    tag?: string
  } & Omit<HTMLButtonAttributes, 'class' | 'aria-label'>

  let { url, label, ratio = '16 / 9', whole = false, concealed = false, tag, ...rest }: Props = $props()
</script>

<button
  class="materials-shot"
  class:is-concealed={concealed}
  class:is-whole={whole}
  style:aspect-ratio={ratio}
  type="button"
  aria-label={label}
  title="Открыть крупно"
  {...rest}
>
  {#if url}<img src={url} alt="" />{/if}
  {#if tag}<span class="materials-shot-tag"><Icon name="eye-off" />{tag}</span>{/if}
</button>

<style>
  .materials-shot {
    position: relative;
    display: block;
    width: 100%;
    min-width: 0;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: repeating-linear-gradient(135deg, var(--bg) 0 6px, var(--surface-disabled) 6px 12px);
    cursor: zoom-in;

    img {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .materials-shot.is-whole {
    img {
      object-fit: contain;
    }
  }

  .materials-shot::after {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    content: '';
    transition: box-shadow 0.2s;
  }

  .materials-shot:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .materials-shot.is-concealed {
    img {
      opacity: 0.45;
      filter: grayscale(0.8);
    }
  }

  .materials-shot-tag {
    position: absolute;
    top: 8px;
    left: 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;

    :global(.icon) {
      width: 12px;
      height: 12px;
    }
  }

  @media (hover: hover) {
    .materials-shot:hover::after {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }
</style>

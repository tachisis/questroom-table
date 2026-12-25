<script lang="ts">
  // What a handout holds: a text, or a picture with its caption. The picture opens large.
  import type { Handout } from '../../repositories/handouts.ts'
  import MaterialsShot from '../materials/MaterialsShot.svelte'
  import MarkdownText from '../materials/MarkdownText.svelte'

  interface Props {
    handout: Handout
    imageUrl: string | null
    onzoom: () => void
  }
  let { handout, imageUrl, onzoom }: Props = $props()
</script>

{#if handout.imagePath}
  <figure class="handout-content-figure">
    <MaterialsShot
      url={imageUrl}
      label="Картинка: открыть крупно"
      ratio="3 / 2"
      whole
      data-testid="materials-handout-image"
      onclick={onzoom}
    />
    {#if handout.caption}
      <figcaption data-testid="materials-handout-caption">{handout.caption}</figcaption>
    {/if}
  </figure>
{:else}
  <MarkdownText text={handout.body ?? ''} class="handout-content-paper" testId="materials-handout-body" />
{/if}

<style>
  :global(.handout-content-paper) {
    margin: 0;
    padding: 20px 24px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text);
    font: 400 16px/1.7 var(--font-text);
    overflow-wrap: anywhere;
  }

  .handout-content-figure {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;

    figcaption {
      color: var(--text-2);
      font: 400 14px/1.45 var(--font-text);
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
  }

  @media (width <= 600px) {
    :global(.handout-content-paper) {
      padding: 14px 16px;
    }
  }
</style>

<script lang="ts">
  // A handout in the place of the map: a long text scrolls, a picture fits in whole with its caption under it
  import type { Handout } from '../../repositories/handouts.ts'
  import MarkdownText from '../materials/MarkdownText.svelte'

  let { handout, imageUrl }: { handout: Handout; imageUrl: string | null } = $props()
</script>

{#if handout.imagePath}
  <figure class="table-handout-picture">
    {#if imageUrl}<img src={imageUrl} alt={handout.title} data-testid="table-handout-image" />{/if}
    {#if handout.caption}<figcaption data-testid="table-handout-caption">{handout.caption}</figcaption>{/if}
  </figure>
{:else}
  <!-- The keyboard scrolls it as well -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="table-handout-text table-scroll" role="group" aria-label={handout.title} tabindex="0">
    <MarkdownText text={handout.body ?? ''} class="table-handout-body" testId="table-handout-body" />
  </div>
{/if}

<style>
  .table-handout-picture {
    position: absolute;

    /* below the bar with the title */
    inset: 56px 0 0;
    display: flex;
    flex-direction: column;
    margin: 0;

    img {
      min-height: 0;
      flex: 1;
      object-fit: contain;
    }

    figcaption {
      max-height: 30%;
      flex: none;
      overflow-y: auto;
      padding: 12px 24px;
      color: var(--text-2);
      font: 400 14px/1.45 var(--font-text);
      overflow-wrap: anywhere;
      text-align: center;
      white-space: pre-line;
    }
  }

  .table-handout-text {
    position: absolute;
    inset: 56px 0 0;
    padding: 8px 24px 32px;

    :global(.table-handout-body) {
      max-width: 620px;
      margin: 0 auto;
      color: var(--text);
      font: 400 18px/1.65 var(--font-text);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
  }

  .table-handout-text:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }
</style>

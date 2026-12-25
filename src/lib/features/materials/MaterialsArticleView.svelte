<script lang="ts">
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { deleteWorldArticle, type WorldArticle } from '../../repositories/world.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import MaterialsShot from './MaterialsShot.svelte'
  import MarkdownText from './MarkdownText.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    article: WorldArticle
    imageUrl: string | null
    isMaster: boolean
    panel: MaterialsPanel
  }
  let { article, imageUrl, isMaster, panel }: Props = $props()

  function removeArticle() {
    const removed = article
    void panel.apply(removed.id, () => deleteWorldArticle(supabase, removed))
  }
</script>

<article
  class="materials-reading"
  aria-labelledby="materials-view-title"
  data-testid="materials-view"
  data-article-id={article.id}
>
  <div class="materials-scroll">
    <div class="materials-column is-text">
      <h2 class="materials-heading" id="materials-view-title" tabindex="-1" data-testid="materials-view-title">
        {article.title}
      </h2>
      {#if article.image_path}
        <MaterialsShot
          url={imageUrl}
          label="Картинка: открыть крупно"
          ratio="21 / 9"
          data-testid="materials-article-image"
          onclick={() => (panel.zoomed = 'image')}
        />
      {/if}
      {#if article.body}
        <MarkdownText text={article.body} class="materials-article-body" testId="materials-article-body" />
      {:else}
        <p class="materials-void" data-testid="materials-article-empty">Текст пока не добавлен</p>
      {/if}
    </div>
  </div>
  {#if isMaster && !isWindowTooSmall()}
    <footer class="materials-foot">
      <StatusMessage>Удалённая статья пропадёт у всех, вернуть её нельзя.</StatusMessage>
      <ConfirmButton
        label="Удалить статью"
        data-testid="materials-article-delete"
        disabled={panel.isSaving(article.id)}
        onconfirm={removeArticle}
      />
    </footer>
  {/if}
</article>

<style>
  /* Read at length, so larger than any other text of the section */
  :global(.materials-article-body) {
    font: 400 16px/1.7 var(--font-text);
    text-wrap: pretty;
  }
</style>

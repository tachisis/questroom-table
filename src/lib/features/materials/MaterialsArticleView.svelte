<script lang="ts">
  import { deleteWorldArticle, setWorldArticleOpen, type WorldArticle } from '../../repositories/world.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { describeError } from './describe-error.ts'
  import MaterialsAccess from './MaterialsAccess.svelte'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    article: WorldArticle
    imageUrl: string | null
    isMaster: boolean
    reload: () => Promise<void>
    onzoom: () => void
    onedit: () => void
    onclose: () => void
  }
  let { article, imageUrl, isMaster, reload, onzoom, onedit, onclose }: Props = $props()

  let busy = $state(false)
  let error = $state('')

  async function apply(change: () => Promise<unknown>) {
    if (busy) return
    busy = true
    error = ''
    try {
      await change()
      await reload()
    } catch (cause) {
      error = describeError(cause)
    } finally {
      busy = false
    }
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="materials-view-title"
  data-testid="materials-view"
  data-article-id={article.id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <h2 class="materials-title" id="materials-view-title" data-testid="materials-view-title">{article.title}</h2>
    <div class="materials-tools">
      {#if isMaster}
        <IconButton icon="edit" label="Редактировать" data-testid="materials-edit" onclick={onedit} />
      {/if}
      <IconButton icon="close" label="Закрыть" data-testid="materials-close" onclick={onclose} />
    </div>
  </header>
  <div class="materials-scroll">
    {#if article.image_path}
      <MaterialsShot
        url={imageUrl}
        label="Картинка: открыть крупно"
        data-testid="materials-article-image"
        onclick={onzoom}
      />
    {/if}
    {#if isMaster}
      <MaterialsAccess
        isOpen={article.is_open_to_players}
        {busy}
        ontoggle={() => void apply(() => setWorldArticleOpen(supabase, article.id, !article.is_open_to_players))}
      />
    {/if}
    {#if article.body}
      <p class="materials-text materials-article-body" data-testid="materials-article-body">{article.body}</p>
    {:else if isMaster}
      <StatusMessage>В статье пока только заголовок.</StatusMessage>
    {/if}
  </div>
  {#if isMaster}
    <footer class="materials-foot">
      {#if error}
        <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-view-message">
          {error}
        </StatusMessage>
      {/if}
      <div class="materials-foot-actions">
        <ConfirmButton
          label="Удалить статью"
          data-testid="materials-article-delete"
          disabled={busy}
          onconfirm={() => void apply(() => deleteWorldArticle(supabase, article))}
        />
      </div>
    </footer>
  {/if}
</aside>

<style>
  /* Read at length, so larger than the notes of the other panels */
  .materials-article-body {
    font: 400 15px/1.6 var(--font-text);
  }
</style>

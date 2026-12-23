<script lang="ts">
  // «Мир»: articles that the master opens to players (docs/world-and-rules.md)
  import { onMount, type Snippet } from 'svelte'
  import { listWorldArticles, type WorldArticle } from '../../repositories/world.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import Icon from '../../ui/Icon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsArticleForm from './MaterialsArticleForm.svelte'
  import MaterialsArticleView from './MaterialsArticleView.svelte'
  import MaterialsCard from './MaterialsCard.svelte'
  import MaterialsImageViewer from './MaterialsImageViewer.svelte'
  import MaterialsListState from './MaterialsListState.svelte'

  interface Props {
    isMaster: boolean
    guard: LeaveGuard
    assets: TableAssetUrls
    tabs: Snippet
  }
  let { isMaster, guard, assets, tabs }: Props = $props()

  const feed = new MaterialsFeed<WorldArticle[]>(() => listWorldArticles(supabase))
  onMount(() => feed.start())

  const articles = $derived(feed.data ?? [])
  // A new article has no id until its first save
  let panel = $state<{ mode: 'view' | 'form'; id: string | null } | null>(null)
  const current = $derived(articles.find((article) => article.id === panel?.id))
  // An article that the master closed or deleted takes its panel with it
  const viewed = $derived(panel?.mode === 'view' ? current : undefined)
  let zoomed = $state(false)
  const viewerOpen = $derived(zoomed && !!current?.image_path)

  $effect(() => {
    // Opened again later, it must not bring the panel back
    if (panel?.mode === 'view' && feed.data && !current) panel = null
    if (zoomed && !viewerOpen) zoomed = false
  })

  const imageUrl = (article: WorldArticle | undefined) => assets.url('world-images', article?.image_path)

  function openPanel(next: typeof panel) {
    guard.leave(() => {
      zoomed = false
      panel = next
    })
  }
</script>

{#snippet addButton()}
  <PrimaryButton size="small" data-testid="materials-add" onclick={() => openPanel({ mode: 'form', id: null })}>
    <Icon name="plus" /><span>Добавить статью</span>
  </PrimaryButton>
{/snippet}

<div class="materials-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    {@render tabs()}
    {#if isMaster && articles.length}{@render addButton()}{/if}
  </header>
  <MaterialsListState
    loadingText="Загружаем статьи…"
    errorTitle="Статьи не загрузились"
    emptyTitle={isMaster ? 'Статей пока нет' : 'Здесь появится то, что вы узнаете о мире'}
    emptyText={isMaster ? 'Напиши первую. Игроки не увидят её, пока ты её не откроешь.' : undefined}
    loaded={feed.data !== null}
    failed={feed.failed}
    empty={articles.length === 0}
    action={isMaster ? addButton : undefined}
    onretry={feed.retry}
  >
    <div class="materials-grid" data-testid="materials-articles">
      {#each articles as article (article.id)}
        <MaterialsCard
          title={article.title}
          url={imageUrl(article)}
          excerpt={article.image_path ? '' : article.body}
          selected={panel?.id === article.id}
          concealed={isMaster && !article.is_open_to_players}
          data-testid="materials-card"
          data-article-id={article.id}
          data-open={article.is_open_to_players}
          onclick={() => {
            if (panel?.id !== article.id) openPanel({ mode: 'view', id: article.id })
          }}
        />
      {/each}
    </div>
  </MaterialsListState>
</div>

{#if panel?.mode === 'form'}
  {#key panel}
    <MaterialsArticleForm
      initial={current}
      article={current}
      imageUrl={imageUrl(current)}
      {guard}
      oncreated={(id) => {
        // Not a new panel: the form with its unsaved texts must stay
        if (panel) panel.id = id
      }}
      reload={feed.reload}
      onzoom={() => (zoomed = true)}
      onclose={() => openPanel(null)}
    />
  {/key}
{:else if viewed}
  <!-- Errors and the armed «Точно удалить?» belong to one article -->
  {#key viewed.id}
    <MaterialsArticleView
      article={viewed}
      imageUrl={imageUrl(viewed)}
      {isMaster}
      reload={feed.reload}
      onzoom={() => (zoomed = true)}
      onedit={() => openPanel({ mode: 'form', id: viewed.id })}
      onclose={() => openPanel(null)}
    />
  {/key}
{/if}

{#if viewerOpen && current}
  <MaterialsImageViewer
    title="Мир"
    images={[{ key: current.id, url: imageUrl(current), caption: current.title }]}
    current={current.id}
    onclose={() => (zoomed = false)}
  />
{/if}

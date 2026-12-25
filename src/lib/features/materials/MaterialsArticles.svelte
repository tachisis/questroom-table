<script lang="ts">
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  // «Мир»: articles that the master opens to players (docs/world-and-rules.md)
  import { onMount, untrack, type Snippet } from 'svelte'
  import { listWorldArticles, setWorldArticleOpen, type WorldArticle } from '../../repositories/world.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsArticleForm from './MaterialsArticleForm.svelte'
  import MaterialsArticleView from './MaterialsArticleView.svelte'
  import MaterialsBrowser from './MaterialsBrowser.svelte'
  import MaterialsImageViewer from './MaterialsImageViewer.svelte'
  import { renderMarkdownExcerpt } from './markdown.ts'
  import { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    isMaster: boolean
    guard: LeaveGuard
    assets: TableAssetUrls
    tabs: Snippet
  }
  let { isMaster, guard, assets, tabs }: Props = $props()

  const feed = new MaterialsFeed<WorldArticle[]>(() => listWorldArticles(supabase))
  onMount(() => feed.start())

  const panel = new MaterialsPanel(
    untrack(() => guard),
    feed.reload,
  )
  const articles = $derived(feed.data ?? [])
  const current = $derived(articles.find((article) => article.id === panel.id))
  const viewerOpen = $derived(panel.zoomed !== null && !!current?.image_path)

  $effect(() => {
    if (panel.zoomed !== null && !viewerOpen) panel.zoomed = null
  })

  const imageUrl = (article: WorldArticle | undefined) => assets.url('world-images', article?.image_path)
</script>

<MaterialsBrowser
  {isMaster}
  {panel}
  items={articles.map((article) => ({
    id: article.id,
    title: article.title,
    url: imageUrl(article),
    excerpt: article.image_path ? '' : renderMarkdownExcerpt(article.body),
    isOpen: article.is_open_to_players,
  }))}
  loaded={feed.data !== null}
  failed={feed.failed}
  texts={{
    loading: 'Загружаем статьи…',
    error: 'Статьи не загрузились',
    empty: isMaster ? 'Статей пока нет' : 'Здесь появится то, что вы узнаете о мире',
    emptyHint:
      isMaster && !isWindowTooSmall() ? 'Напиши первую. Игроки не увидят её, пока ты её не откроешь.' : undefined,
    add: 'Добавить статью',
    list: 'Все статьи',
  }}
  emptyIcon="document"
  onaccess={(id, isOpen) => setWorldArticleOpen(supabase, id, isOpen)}
  onretry={feed.retry}
  {tabs}
>
  {#snippet view()}
    {#if current}<MaterialsArticleView article={current} imageUrl={imageUrl(current)} {isMaster} {panel} />{/if}
  {/snippet}
  {#snippet form()}
    <MaterialsArticleForm
      initial={current}
      article={current}
      imageUrl={imageUrl(current)}
      {guard}
      oncreated={(id) => (panel.id = id)}
      reload={feed.reload}
      onzoom={() => (panel.zoomed = 'image')}
      onclose={panel.finish}
    />
  {/snippet}
</MaterialsBrowser>

{#if viewerOpen && current}
  <MaterialsImageViewer
    title="Мир"
    images={[{ key: current.id, url: imageUrl(current), caption: current.title }]}
    current={current.id}
    onclose={() => (panel.zoomed = null)}
  />
{/if}

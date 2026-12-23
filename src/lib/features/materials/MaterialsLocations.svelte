<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte'
  import {
    listLocationScenes,
    listMaterialLocations,
    setLocationOpen,
    type LocationScene,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import { countLabel } from '../scene-editor/format.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import { SavedNotice } from '../../ui/saved-notice.svelte.ts'
  import MaterialsBrowser from './MaterialsBrowser.svelte'
  import MaterialsImageViewer, { type ViewerImage } from './MaterialsImageViewer.svelte'
  import MaterialsLocationForm from './MaterialsLocationForm.svelte'
  import MaterialsLocationView from './MaterialsLocationView.svelte'
  import { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    isMaster: boolean
    guard: LeaveGuard
    assets: TableAssetUrls
    tabs: Snippet
  }
  let { isMaster, guard, assets, tabs }: Props = $props()

  const feed = new MaterialsFeed(async (): Promise<{ locations: MaterialLocation[]; scenes: LocationScene[] }> => {
    const [locations, scenes] = await Promise.all([
      listMaterialLocations(supabase, isMaster),
      isMaster ? listLocationScenes(supabase) : [],
    ])
    return { locations, scenes }
  })
  onMount(() => feed.start())

  const panel = new MaterialsPanel(
    untrack(() => guard),
    feed.reload,
  )
  const notesSaved = new SavedNotice()
  // The mark must not move to another location opened meanwhile
  let savedNotesId = $state<string | null>(null)
  const locations = $derived(feed.data?.locations ?? [])
  const current = $derived(locations.find((location) => location.id === panel.id))

  const images = $derived<ViewerImage[]>(
    current
      ? [
          ...(current.backgroundPath
            ? [
                {
                  key: 'background',
                  url: assets.url('location-backgrounds', current.backgroundPath),
                  caption: 'фон',
                },
              ]
            : []),
          ...current.maps.map((map) => ({
            key: map.id,
            url: panel.zoomed ? assets.url('location-maps', map.storage_path) : null,
            caption: map.label,
          })),
        ]
      : [],
  )
  const viewerOpen = $derived(panel.zoomed !== null && images.some((image) => image.key === panel.zoomed))

  $effect(() => {
    if (panel.zoomed !== null && !viewerOpen) panel.zoomed = null
  })

  // What players see of the open location, or will see once it is opened
  const accessText = $derived.by(() => {
    if (!current) return undefined
    const total = current.maps.length
    const open = current.maps.filter((map) => map.is_open_to_players).length
    if (!total) {
      return current.isOpen
        ? 'Игроки видят название, фон и описание'
        : 'Когда откроешь, игроки увидят название, фон и описание'
    }
    const count = `${countLabel(open, ['карту', 'карты', 'карт'])} из ${total}`
    if (current.isOpen) return open ? `Игроки видят ${count}` : 'Карты игроки не видят'
    return open ? `Когда откроешь, игроки увидят ${count}` : 'Когда откроешь, карты останутся скрыты'
  })

  function coverUrl(location: MaterialLocation) {
    return location.backgroundPath
      ? assets.url('location-backgrounds', location.backgroundPath)
      : assets.url('location-maps', location.maps[0]?.storage_path)
  }
</script>

<MaterialsBrowser
  {isMaster}
  {panel}
  items={locations.map((location) => ({
    id: location.id,
    title: location.title,
    url: coverUrl(location),
    isOpen: location.isOpen,
  }))}
  loaded={feed.data !== null}
  failed={feed.failed}
  texts={{
    loading: 'Загружаем локации…',
    error: 'Локации не загрузились',
    empty: isMaster ? 'Локаций пока нет' : 'Здесь появятся места, которые откроет мастер',
    emptyHint: isMaster ? 'Добавь первую. Игроки не увидят её, пока ты её не откроешь.' : undefined,
    add: 'Добавить локацию',
    list: 'Все локации',
  }}
  emptyIcon="place"
  {accessText}
  onaccess={(id, isOpen) => setLocationOpen(supabase, id, isOpen)}
  onretry={feed.retry}
  {tabs}
>
  {#snippet view()}
    {#if current}<MaterialsLocationView
        location={current}
        {isMaster}
        {assets}
        {panel}
        notesSaved={notesSaved.visible && savedNotesId === current.id}
      />{/if}
  {/snippet}
  {#snippet form()}
    <MaterialsLocationForm
      initial={current}
      location={current}
      scenes={feed.data?.scenes ?? []}
      {guard}
      {assets}
      oncreated={(id) => (panel.id = id)}
      reload={feed.reload}
      onzoom={(key) => (panel.zoomed = key)}
      onnotessaved={() => {
        savedNotesId = panel.id
        notesSaved.show()
      }}
      onclose={panel.finish}
    />
  {/snippet}
</MaterialsBrowser>

{#if viewerOpen && panel.zoomed !== null && current}
  <MaterialsImageViewer
    title={current.title}
    {images}
    bind:current={panel.zoomed}
    onclose={() => (panel.zoomed = null)}
  />
{/if}

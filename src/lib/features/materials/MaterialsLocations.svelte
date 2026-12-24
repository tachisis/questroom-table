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
  import { editorPlace } from '../scene-editor/editor-place.svelte.ts'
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
  // The scene editor sends the master here for a new location or for one it knows
  let locationRequest = untrack(() => (isMaster ? editorPlace.takeLocationRequest() : null))
  $effect(() => {
    if (!feed.data || !locationRequest) return
    const request = locationRequest
    locationRequest = null
    untrack(() => {
      if (request === 'new') panel.add()
      else if (locations.some((location) => location.id === request.id)) panel.edit(request.id)
    })
  })
  const notesSaved = new SavedNotice()
  // The mark must not move to another location opened meanwhile
  let savedNotesId = $state<string | null>(null)
  const locations = $derived(feed.data?.locations ?? [])
  const scenes = $derived(feed.data?.scenes ?? [])
  const current = $derived(locations.find((location) => location.id === panel.id))

  const images = $derived<ViewerImage[]>(
    current
      ? [
          ...current.maps.map((map) => ({
            key: map.id,
            url: panel.zoomed ? assets.url('location-maps', map.storage_path) : null,
            caption: map.label,
          })),
          ...current.photos.map((photo, index) => ({
            key: photo.id,
            url: panel.zoomed ? assets.url('location-photos', photo.storage_path) : null,
            caption: photo.caption || `фото ${index + 1}`,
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
    const { maps, photos } = current
    if (!maps.length && !photos.length) {
      return current.isOpen ? 'Игроки видят название и описание' : 'Когда откроешь, игроки увидят название и описание'
    }
    const countOpen = (items: { is_open_to_players: boolean }[]) =>
      items.filter((item) => item.is_open_to_players).length
    if (countOpen(maps) || countOpen(photos)) {
      const counts = [
        ...(maps.length ? [`${countLabel(countOpen(maps), ['карту', 'карты', 'карт'])} из ${maps.length}`] : []),
        ...(photos.length ? [`${countOpen(photos)} фото из ${photos.length}`] : []),
      ].join(' и ')
      return current.isOpen ? `Игроки видят ${counts}` : `Когда откроешь, игроки увидят ${counts}`
    }
    const hidden = [...(maps.length ? ['карты'] : []), ...(photos.length ? ['фото'] : [])].join(' и ')
    return current.isOpen
      ? `${hidden[0].toUpperCase()}${hidden.slice(1)} игроки не видят`
      : `Когда откроешь, ${hidden} останутся скрыты`
  })

  // A photo shows the place better than its plan
  function coverUrl({ photos, maps }: MaterialLocation) {
    return photos.length
      ? assets.url('location-photos', photos[0].storage_path)
      : assets.url('location-maps', maps[0]?.storage_path)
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
        scenes={scenes.filter((scene) => scene.location_id === current.id)}
        notesSaved={notesSaved.visible && savedNotesId === current.id}
      />{/if}
  {/snippet}
  {#snippet form()}
    <MaterialsLocationForm
      initial={current}
      location={current}
      {scenes}
      {guard}
      {assets}
      oncreated={(id) => {
        panel.id = id
        editorPlace.locationCreated(id)
      }}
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

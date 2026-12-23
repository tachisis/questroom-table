<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import {
    listLocationScenes,
    listMaterialLocations,
    type LocationScene,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import Icon from '../../ui/Icon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsCard from './MaterialsCard.svelte'
  import MaterialsImageViewer, { type ViewerImage } from './MaterialsImageViewer.svelte'
  import MaterialsListState from './MaterialsListState.svelte'
  import MaterialsLocationForm from './MaterialsLocationForm.svelte'
  import MaterialsLocationView from './MaterialsLocationView.svelte'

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

  const locations = $derived(feed.data?.locations ?? [])
  // A new location has no id until its first save
  let panel = $state<{ mode: 'view' | 'form'; id: string | null } | null>(null)
  const current = $derived(locations.find((location) => location.id === panel?.id))
  // A location that the master closed or removed takes its panel with it
  const viewed = $derived(panel?.mode === 'view' ? current : undefined)

  $effect(() => {
    // Opened again later, it must not bring the panel back
    if (panel?.mode === 'view' && feed.data && !current) panel = null
  })

  let zoomed = $state<string | null>(null)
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
            url: zoomed ? assets.url('location-maps', map.storage_path) : null,
            caption: map.label,
          })),
        ]
      : [],
  )
  const viewerOpen = $derived(zoomed !== null && images.some((image) => image.key === zoomed))

  $effect(() => {
    if (zoomed !== null && !viewerOpen) zoomed = null
  })

  function cardUrl(location: MaterialLocation) {
    return location.backgroundPath
      ? assets.url('location-backgrounds', location.backgroundPath)
      : assets.url('location-maps', location.maps[0]?.storage_path)
  }

  function openPanel(next: typeof panel) {
    guard.leave(() => {
      zoomed = null
      panel = next
    })
  }
</script>

{#snippet addButton()}
  <PrimaryButton size="small" data-testid="materials-add" onclick={() => openPanel({ mode: 'form', id: null })}>
    <Icon name="plus" /><span>Добавить локацию</span>
  </PrimaryButton>
{/snippet}

<div class="materials-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    {@render tabs()}
    {#if isMaster && locations.length}{@render addButton()}{/if}
  </header>
  <MaterialsListState
    loadingText="Загружаем локации…"
    errorTitle="Локации не загрузились"
    emptyTitle={isMaster ? 'Локаций пока нет' : 'Здесь появятся места, которые откроет мастер'}
    emptyText={isMaster ? 'Добавь первую. Игроки не увидят её, пока ты её не откроешь.' : undefined}
    loaded={feed.data !== null}
    failed={feed.failed}
    empty={locations.length === 0}
    action={isMaster ? addButton : undefined}
    onretry={feed.retry}
  >
    <div class="materials-grid" data-testid="materials-locations">
      {#each locations as location (location.id)}
        <MaterialsCard
          title={location.title}
          url={cardUrl(location)}
          selected={panel?.id === location.id}
          concealed={isMaster && !location.isOpen}
          data-testid="materials-card"
          data-location-id={location.id}
          data-open={location.isOpen}
          onclick={() => {
            if (panel?.id !== location.id) openPanel({ mode: 'view', id: location.id })
          }}
        />
      {/each}
    </div>
  </MaterialsListState>
</div>

{#if panel?.mode === 'form'}
  {#key panel}
    <MaterialsLocationForm
      initial={current}
      location={current}
      scenes={feed.data?.scenes ?? []}
      {guard}
      {assets}
      oncreated={(id) => {
        // Not a new panel: the form with its unsaved texts must stay
        if (panel) panel.id = id
      }}
      reload={feed.reload}
      onzoom={(key) => (zoomed = key)}
      onclose={() => openPanel(null)}
    />
  {/key}
{:else if viewed}
  <!-- Errors and the armed «Точно убрать?» belong to one location -->
  {#key viewed.id}
    <MaterialsLocationView
      location={viewed}
      {isMaster}
      {assets}
      reload={feed.reload}
      onzoom={(key) => (zoomed = key)}
      onedit={() => openPanel({ mode: 'form', id: viewed.id })}
      onclose={() => openPanel(null)}
    />
  {/key}
{/if}

{#if viewerOpen && zoomed !== null && current}
  <MaterialsImageViewer title={current.title} {images} bind:current={zoomed} onclose={() => (zoomed = null)} />
{/if}

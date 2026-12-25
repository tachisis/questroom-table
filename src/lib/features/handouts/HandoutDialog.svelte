<script lang="ts">
  // A handout, the list of the new ones or the things of a character, over any section: what is typed there is not
  // lost. Mounted while it is open.
  import { onDestroy } from 'svelte'
  import type { Handout } from '../../repositories/handouts.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import MaterialsCard from '../materials/MaterialsCard.svelte'
  import MaterialsImageViewer from '../materials/MaterialsImageViewer.svelte'
  import MaterialsListState from '../materials/MaterialsListState.svelte'
  import { renderMarkdownExcerpt } from '../materials/markdown.ts'
  import { activeOnly, describeViewers, playerTag } from '../materials/recipients.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import HandoutContent from './HandoutContent.svelte'
  import HandoutOwnerActions from './HandoutOwnerActions.svelte'

  let { profileId }: { profileId: ProfileId } = $props()
  const assets = new TableAssetUrls()
  onDestroy(() => assets.dispose())

  const viewer = $derived(handouts.viewer)
  const isMaster = $derived(profileId === 'master')
  const things = $derived(viewer?.list && 'owner' in viewer.list ? viewer.list : null)
  // Whatever has been taken away leaves the list, and what has been passed on leaves the things
  const isListed = (handout: Handout) => !things || handout.owner === things.owner
  const current = $derived.by(() => {
    const handout = handouts.find(viewer?.id)
    return handout && isListed(handout) ? handout : undefined
  })
  const listed = $derived.by(() => {
    if (things) {
      const own = (handouts.data ?? []).filter(isListed)
      // The master's list goes by the last save, the things by when the player got them
      return own.sort((a, b) => (b.ownedAt ?? '').localeCompare(a.ownedAt ?? ''))
    }
    const ids = viewer?.list && 'ids' in viewer.list ? viewer.list.ids : []
    return ids.flatMap((id) => handouts.find(id) ?? [])
  })
  const title = $derived.by(() => {
    if (current) return current.title
    if (!things) return 'Новые находки'
    return isMaster ? `Вещи · ${profiles.nameOf(things.owner)}` : 'Вещи'
  })
  const tag = $derived(current ? playerTag(current, profileId) : '')
  let zoomed = $state(false)
  let picker = $state<'show' | 'pass' | null>(null)

  // Each handout opens without a choice of players; a reload of the same one keeps the choice
  const currentId = $derived(current?.id)
  $effect(() => {
    void currentId
    picker = null
  })

  // The master has closed it, or its owner no longer shows it
  $effect(() => {
    if (!viewer || !handouts.data) return
    if (viewer.id ? !current : !things && !listed.length) handouts.back()
  })

  $effect(() => {
    if (current) handouts.markSeen(current)
  })

  $effect(() => {
    if (!current?.imagePath) zoomed = false
  })
</script>

{#if viewer}
  <OverlayDialog
    {title}
    width={current ? 640 : 920}
    testId="handout-dialog"
    onback={viewer.list && viewer.id ? handouts.back : undefined}
    onescape={() => {
      const isOpen = picker !== null
      picker = null
      return isOpen
    }}
    onclose={handouts.closeViewer}
  >
    {#if current}
      <div class="handout-dialog-scroll">
        {#if tag}<FieldLabel as="p" tone="info" data-testid="handout-dialog-tag">{tag}</FieldLabel>{/if}
        <HandoutContent
          handout={current}
          imageUrl={assets.url('handout-images', current.imagePath)}
          onzoom={() => (zoomed = true)}
        />
        {#if current.owner && (isMaster || current.owner === profileId)}
          {#key current.id}<HandoutOwnerActions handout={current} {isMaster} bind:picker />{/key}
        {/if}
      </div>
    {:else}
      <MaterialsListState
        loadingText="Загружаем вещи…"
        errorTitle="Вещи не загрузились"
        emptyTitle="Вещей пока нет"
        loaded={handouts.data !== null}
        failed={handouts.failed}
        empty={!listed.length}
        onretry={handouts.retry}
      >
        <div class="handout-dialog-scroll is-list">
          {#each listed as handout (handout.id)}
            <MaterialsCard
              title={handout.title}
              url={assets.url('handout-images', handout.imagePath)}
              excerpt={handout.body ? renderMarkdownExcerpt(handout.body) : ''}
              emptyIcon="document"
              isNew={handouts.fresh.includes(handout)}
              tags={things && activeOnly(handout.viewers).length ? [describeViewers(handout)] : []}
              data-testid="handout-dialog-card"
              data-handout-id={handout.id}
              onclick={() => handouts.openFromList(handout.id)}
            />
          {/each}
        </div>
      </MaterialsListState>
    {/if}
  </OverlayDialog>
{/if}

{#if zoomed && current?.imagePath}
  <MaterialsImageViewer
    title="Находки"
    images={[
      {
        key: current.id,
        url: assets.url('handout-images', current.imagePath),
        caption: current.title,
        note: current.caption,
      },
    ]}
    current={current.id}
    onclose={() => (zoomed = false)}
  />
{/if}

<style>
  .handout-dialog-scroll {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: -4px;
    padding: 4px;
    overflow: hidden auto;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;

    > :global(*) {
      flex: none;
    }
  }

  .handout-dialog-scroll.is-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-auto-rows: max-content;
    gap: 16px;
  }
</style>

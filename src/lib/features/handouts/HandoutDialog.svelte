<script lang="ts">
  // A handout, or the list of the new ones, over any section: what is typed there is not lost. Mounted while it is open.
  import { onDestroy } from 'svelte'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import MaterialsCard from '../materials/MaterialsCard.svelte'
  import MaterialsImageViewer from '../materials/MaterialsImageViewer.svelte'
  import { playerTag } from '../materials/recipients.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import HandoutContent from './HandoutContent.svelte'

  let { profileId }: { profileId: ProfileId } = $props()
  const assets = new TableAssetUrls()
  onDestroy(() => assets.dispose())

  const viewer = $derived(handouts.viewer)
  const current = $derived(handouts.find(viewer?.id))
  // Whatever has been taken away leaves the list
  const listed = $derived((viewer?.ids ?? []).flatMap((id) => handouts.find(id) ?? []))
  const tag = $derived(current ? playerTag(current, profileId) : '')
  let zoomed = $state(false)

  // The master has closed it, or its owner no longer shows it
  $effect(() => {
    if (!viewer || !handouts.data) return
    if (viewer.id ? !current : !listed.length) handouts.back()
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
    title={current ? current.title : 'Новые находки'}
    width={current ? 640 : 920}
    testId="handout-dialog"
    onback={viewer.ids && viewer.id ? handouts.back : undefined}
    onclose={handouts.closeViewer}
  >
    <div class="handout-dialog-scroll" class:is-list={!current}>
      {#if current}
        {#if tag}<FieldLabel as="p" tone="info" data-testid="handout-dialog-tag">{tag}</FieldLabel>{/if}
        <HandoutContent
          handout={current}
          imageUrl={assets.url('handout-images', current.imagePath)}
          onzoom={() => (zoomed = true)}
        />
      {:else}
        {#each listed as handout (handout.id)}
          <MaterialsCard
            title={handout.title}
            url={assets.url('handout-images', handout.imagePath)}
            excerpt={handout.body ?? ''}
            emptyIcon="document"
            isNew={handouts.fresh.includes(handout)}
            data-testid="handout-dialog-card"
            data-handout-id={handout.id}
            onclick={() => handouts.openFromList(handout.id)}
          />
        {/each}
      {/if}
    </div>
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

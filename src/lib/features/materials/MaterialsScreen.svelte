<script lang="ts">
  // «Материалы»: locations, handouts, the world and the rules (docs/materials.md, docs/finds.md, docs/world-and-rules.md)
  import { onMount, untrack } from 'svelte'
  import { listHandouts, type Handout } from '../../repositories/handouts.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { router } from '../../router/router.svelte.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import TabButton from '../../ui/TabButton.svelte'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsArticles from './MaterialsArticles.svelte'
  import MaterialsHandouts from './MaterialsHandouts.svelte'
  import MaterialsLeaveDialog from './MaterialsLeaveDialog.svelte'
  import MaterialsLocations from './MaterialsLocations.svelte'
  import MaterialsRules from './MaterialsRules.svelte'
  import './materials.css'

  let { profileId }: { profileId: ProfileId } = $props()
  const isMaster = $derived(profileId === 'master')

  const TABS = [
    { id: 'locations', label: 'Локации' },
    { id: 'handouts', label: 'Находки' },
    { id: 'world', label: 'Мир' },
    { id: 'rules', label: 'Правила' },
  ] as const
  let tab = $state<(typeof TABS)[number]['id']>('locations')
  const guard = new LeaveGuard()
  const assets = new TableAssetUrls()

  // Read on every tab: the tab shows the player how many are new
  const handouts = new MaterialsFeed<Handout[]>(() =>
    listHandouts(
      supabase,
      untrack(() => profileId),
    ),
  )
  const newCount = $derived(isMaster ? 0 : (handouts.data ?? []).filter((handout) => handout.isNew).length)

  $effect(() => guard.resume())

  onMount(() => {
    router.setBeforeLeaveGuard(guard.allows)
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.isUnsaved) event.preventDefault()
    }
    window.addEventListener('beforeunload', askBeforeUnload)
    const stopHandouts = handouts.start()
    return () => {
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', askBeforeUnload)
      stopHandouts()
      assets.dispose()
    }
  })
</script>

{#snippet tabs()}
  <div class="materials-tabs" role="tablist" aria-label="Разделы материалов">
    {#each TABS as item (item.id)}
      <TabButton
        role="tab"
        selected={tab === item.id}
        aria-selected={tab === item.id}
        count={item.id === 'handouts' && newCount ? newCount : undefined}
        data-testid="materials-tab-{item.id}"
        onclick={() => {
          if (tab !== item.id) guard.leave(() => (tab = item.id))
        }}
      >
        {item.label}
      </TabButton>
    {/each}
  </div>
{/snippet}

<section class="materials-screen" aria-labelledby="materials-heading" data-testid="materials-screen" data-tab={tab}>
  <h1 class="materials-visually-hidden" id="materials-heading">Материалы</h1>
  {#if tab === 'locations'}
    <MaterialsLocations {isMaster} {guard} {assets} {tabs} />
  {:else if tab === 'handouts'}
    <MaterialsHandouts self={profileId} feed={handouts} {guard} {assets} {tabs} />
  {:else if tab === 'world'}
    <MaterialsArticles {isMaster} {guard} {assets} {tabs} />
  {:else}
    <MaterialsRules {isMaster} {guard} {tabs} />
  {/if}
  {#if guard.pending}<MaterialsLeaveDialog {guard} />{/if}
</section>

<script lang="ts">
  // «Материалы»: locations, the world and the rules (docs/materials.md, docs/world-and-rules.md)
  import { onMount } from 'svelte'
  import { router } from '../../router/router.svelte.ts'
  import TabButton from '../../ui/TabButton.svelte'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsArticles from './MaterialsArticles.svelte'
  import MaterialsLeaveDialog from './MaterialsLeaveDialog.svelte'
  import MaterialsLocations from './MaterialsLocations.svelte'
  import MaterialsRules from './MaterialsRules.svelte'
  import './materials.css'

  let { isMaster }: { isMaster: boolean } = $props()

  const TABS = [
    { id: 'locations', label: 'Локации' },
    { id: 'world', label: 'Мир' },
    { id: 'rules', label: 'Правила' },
  ] as const
  let tab = $state<(typeof TABS)[number]['id']>('locations')
  const guard = new LeaveGuard()
  const assets = new TableAssetUrls()

  $effect(() => guard.resume())

  onMount(() => {
    router.setBeforeLeaveGuard(guard.allows)
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.isUnsaved) event.preventDefault()
    }
    window.addEventListener('beforeunload', askBeforeUnload)
    return () => {
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', askBeforeUnload)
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
  {:else if tab === 'world'}
    <MaterialsArticles {isMaster} {guard} {assets} {tabs} />
  {:else}
    <MaterialsRules {isMaster} {guard} {tabs} />
  {/if}
  {#if guard.pending}<MaterialsLeaveDialog {guard} />{/if}
</section>

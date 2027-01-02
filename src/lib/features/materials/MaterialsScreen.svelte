<script lang="ts">
  // «Материалы»: locations, handouts, the world and the rules (docs/materials.md, docs/finds.md, docs/world-and-rules.md)
  import { onMount } from 'svelte'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { router } from '../../router/router.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import TabButton from '../../ui/TabButton.svelte'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsArticles from './MaterialsArticles.svelte'
  import MaterialsErrand from './MaterialsErrand.svelte'
  import MaterialsHandouts from './MaterialsHandouts.svelte'
  import LeaveDialog from '../../ui/LeaveDialog.svelte'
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
  let tab = $state<(typeof TABS)[number]['id']>(handouts.takeMaterialsTabRequest() ? 'handouts' : 'locations')
  const isCompact = $derived(isWindowTooSmall())
  // On a player's smartphone the handouts have a tab of their own in the bottom bar
  const shownTabs = $derived(TABS.filter((item) => item.id !== 'handouts' || item.id === tab || isMaster || !isCompact))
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
    {#each shownTabs as item (item.id)}
      <TabButton
        variant={isCompact ? 'chip' : 'section'}
        role="tab"
        selected={tab === item.id}
        aria-selected={tab === item.id}
        count={(item.id === 'handouts' && handouts.fresh.length) || undefined}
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
  <h1 class="visually-hidden" id="materials-heading">Материалы</h1>
  {#if isMaster}<MaterialsErrand />{/if}
  {#if tab === 'locations'}
    <MaterialsLocations {isMaster} {guard} {assets} {tabs} />
  {:else if tab === 'handouts'}
    <MaterialsHandouts self={profileId} {guard} {assets} {tabs} />
  {:else if tab === 'world'}
    <MaterialsArticles {isMaster} {guard} {assets} {tabs} />
  {:else}
    <MaterialsRules isMaster={isMaster && !isCompact} {guard} {tabs} />
  {/if}
  {#if guard.pending}<LeaveDialog
      text="Тексты в форме изменились. Сохранить их?"
      saving={guard.saving}
      onsave={() => void guard.save()}
      ondiscard={() => guard.discard()}
      onstay={() => guard.stay()}
    />{/if}
</section>

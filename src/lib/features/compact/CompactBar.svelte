<script lang="ts">
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import BottomTabs, { type BottomTab } from '../../ui/BottomTabs.svelte'
  import { compactNav, type CompactTab } from './compact-nav.svelte.ts'

  interface Props {
    profileId: ProfileId
    // A section is over the tabs: it belongs to «Ещё»
    inSection?: boolean
    onselect: (tab: CompactTab) => void
  }

  let { profileId, inSection = false, onselect }: Props = $props()

  const tabs = $derived<BottomTab<CompactTab>[]>([
    { id: 'messages', icon: 'message', label: 'Переписки', count: phone.unreadCount(`player:${profileId}`) },
    { id: 'stats', icon: 'sliders', label: 'Показатели', count: gameTable.unseenStatChanges.length },
    { id: 'handouts', icon: 'document', label: 'Находки', count: handouts.fresh.length },
    { id: 'roll', icon: 'd20', label: 'Бросок', count: gameTable.rollRequests.length ? 1 : 0 },
    { id: 'more', icon: 'more', label: 'Ещё' },
  ])
</script>

{#if !compactNav.stepOpen}
  <BottomTabs
    {tabs}
    current={inSection ? 'more' : compactNav.tab}
    label="Разделы"
    testIdPrefix="compact-tab"
    {onselect}
  />
{/if}

<script lang="ts">
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { router } from '../../router/router.svelte.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import BottomTabs, { type BottomTab } from '../../ui/BottomTabs.svelte'
  import { compactNav, type CompactTab } from './compact-nav.svelte.ts'

  interface Props {
    profileId: ProfileId
    // A section is over the tabs: the player's one belongs to «Ещё», the master has a tab for each
    inSection?: boolean
    onselect: (tab: CompactTab) => void
  }

  let { profileId, inSection = false, onselect }: Props = $props()

  const isMaster = $derived(profileId === 'master')
  const tabs = $derived<BottomTab<CompactTab>[]>(
    isMaster
      ? [
          { id: 'messages', icon: 'message', label: 'Переписки', count: phone.unreadCount('master') },
          { id: 'characters', icon: 'person', label: 'Персонажи' },
          { id: 'materials', icon: 'document', label: 'Материалы', count: handouts.fresh.length },
          { id: 'more', icon: 'more', label: 'Ещё' },
        ]
      : [
          { id: 'messages', icon: 'message', label: 'Переписки', count: phone.unreadCount(`player:${profileId}`) },
          { id: 'stats', icon: 'sliders', label: 'Показатели', count: gameTable.unseenStatChanges.length },
          { id: 'handouts', icon: 'document', label: 'Находки', count: handouts.fresh.length },
          { id: 'roll', icon: 'd20', label: 'Бросок', count: gameTable.rollRequests.length ? 1 : 0 },
          { id: 'more', icon: 'more', label: 'Ещё' },
        ],
  )
  const current = $derived.by<CompactTab>(() => {
    if (!inSection) return compactNav.tab
    if (!isMaster) return 'more'
    return router.route === 'characters' ? 'characters' : 'materials'
  })
</script>

{#if !compactNav.stepOpen}
  <BottomTabs {tabs} {current} label="Разделы" testIdPrefix="compact-tab" {onselect} />
{/if}

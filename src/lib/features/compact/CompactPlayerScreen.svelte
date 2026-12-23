<script lang="ts">
  // The player's view for a smartphone: conversations, stats and the d20. Behaviour: docs/smartphone.md
  import '../phone/phone.css'
  import '../table/table.css'
  import { onDestroy, untrack } from 'svelte'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable, initGameTable } from '../../stores/game-table.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BottomTabs, { type BottomTab } from '../../ui/BottomTabs.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { MIN_H, MIN_W } from '../../viewport/viewport.svelte.ts'
  import PhoneScreens from '../phone/PhoneScreens.svelte'
  import TableCharacterPane from '../table/TableCharacterPane.svelte'
  import TableOwnDie from '../table/TableOwnDie.svelte'
  import TableRollsPane from '../table/TableRollsPane.svelte'
  import { ownRoll } from '../table/own-roll.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'

  interface Props {
    profileId: ProfileId
    onlogout: () => void
  }

  let { profileId, onlogout }: Props = $props()

  type Tab = 'messages' | 'contacts' | 'stats' | 'roll'

  let section = $state<'phone' | 'stats' | 'roll'>('phone')
  const assets = new TableAssetUrls()

  const playerName = $derived(profiles.nameOf(profileId))
  const request = $derived(gameTable.rollRequests[0])
  const chatOpen = $derived(section === 'phone' && phone.isOpen && phone.screen === 'chat')
  const currentTab = $derived<Tab>(
    section !== 'phone' ? section : phone.screen === 'contacts' ? 'contacts' : 'messages',
  )

  // Stat changes the player has already seen on the tab
  let seenChangeIds = $state<string[]>([])
  const unseenChanges = $derived(gameTable.statChanges.filter((change) => !seenChangeIds.includes(change.id)))
  $effect(() => {
    if (section === 'stats' && unseenChanges.length) seenChangeIds = gameTable.statChanges.map((change) => change.id)
  })

  const tabs = $derived<BottomTab<Tab>[]>([
    { id: 'messages', icon: 'message', label: 'Переписки', count: phone.unreadCount(`player:${profileId}`) },
    { id: 'contacts', icon: 'person', label: 'Контакты' },
    { id: 'stats', icon: 'sliders', label: 'Показатели', count: unseenChanges.length },
    { id: 'roll', icon: 'd20', label: 'Бросок', count: request ? 1 : 0 },
  ])

  // Untracked: the first reads look at the store's own state
  $effect(() => {
    const id = profileId
    return untrack(() => initGameTable(id))
  })

  $effect(ownRoll.open)

  // Dice of others do not fall here, and must not fall later on the table either
  $effect(() => {
    if (gameTable.arrivedRoll) gameTable.dismissArrivedRoll()
  })

  // The phone is open for as long as its tabs are. App may close it from outside: after a window that has just
  // become small, for example
  $effect(() => {
    if (section !== 'phone') untrack(() => phone.close())
    else if (!phone.isOpen && phone.profileId === profileId) untrack(() => phone.open({ owner: `player:${profileId}` }))
  })

  // The system «Back» leaves a conversation for the list, not the site: an open conversation has an entry of its own.
  // Left with a button, it takes the entry away. history.back() is not immediate, and a conversation opened meanwhile
  // gets its entry only after that.
  let hasChatEntry = false
  let removingChatEntry = false

  function syncChatEntry() {
    if (removingChatEntry || chatOpen === hasChatEntry) return
    if (chatOpen) {
      window.history.pushState({ compactChat: true }, '')
      hasChatEntry = true
    } else {
      removingChatEntry = true
      window.history.back()
    }
  }

  function handleHistoryStep() {
    if (!hasChatEntry) return
    hasChatEntry = false
    if (removingChatEntry) {
      removingChatEntry = false
      syncChatEntry()
    } else if (chatOpen) phone.showScreen('messages')
  }

  $effect(() => {
    void chatOpen
    untrack(syncChatEntry)
  })

  onDestroy(() => {
    if (hasChatEntry && !removingChatEntry) window.history.back()
    phone.close()
    assets.dispose()
  })

  function selectTab(tab: Tab) {
    if (tab === 'stats' || tab === 'roll') {
      section = tab
      return
    }
    section = 'phone'
    if (!phone.isOpen) phone.open({ owner: `player:${profileId}` })
    phone.showScreen(tab)
  }

  function refreshWhenVisible() {
    if (document.visibilityState !== 'visible') return
    gameTable.refresh()
    phone.refresh()
  }
</script>

<svelte:window onpopstate={handleHistoryStep} />
<svelte:document onvisibilitychange={refreshWhenVisible} />

<div class="compact-player" data-testid="compact-player" data-tab={currentTab}>
  {#if gameTable.errorMessage}
    <div class="compact-error">
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="table-error">
        {gameTable.errorMessage}
      </StatusMessage>
    </div>
  {/if}
  {#if request && section !== 'roll'}
    <div class="compact-request" role="status" data-testid="compact-roll-request">
      <div class="compact-request-text">
        <FieldLabel as="p" tone="alert"><span>Мастер просит бросок</span></FieldLabel>
        <p>{request.label}</p>
      </div>
      <SecondaryButton data-testid="compact-roll-request-open" onclick={() => selectTab('roll')}>
        <Icon name="d20" />К броску
      </SecondaryButton>
    </div>
  {/if}

  {#if section === 'phone'}
    <section class="compact-section compact-phone" aria-label="Телефон персонажа">
      {#if phone.isOpen}<PhoneScreens {assets} ownerLabel="Телефон · {playerName}" hideTabs />{/if}
    </section>
  {:else if section === 'stats'}
    <section class="compact-section compact-stats table-scroll" aria-label="Показатели">
      <TableCharacterPane isMaster={false} {profileId} {assets} compact />
      <div class="table-pane">
        <p class="compact-hint">
          Полный стол с картой и фото открывается на экране от {MIN_W} × {MIN_H} px: на компьютере или большом планшете.
        </p>
        <SecondaryButton wide data-testid="logout-button" onclick={onlogout}>
          <Icon name="logout" />Выйти
        </SecondaryButton>
      </div>
    </section>
  {/if}
  <!-- Always mounted: a die thrown here lands and is recorded while the player looks at another tab -->
  <section class="compact-section compact-roll" aria-label="Бросок" hidden={section !== 'roll'}>
    <div class="compact-roll-scroll table-scroll">
      <TableRollsPane {profileId} />
    </div>
    {#if ownRoll.current}
      <div class="compact-die">
        <TableOwnDie rollerName={playerName} />
      </div>
    {/if}
  </section>

  {#if !chatOpen}
    <BottomTabs {tabs} current={currentTab} label="Разделы" testIdPrefix="compact-tab" onselect={selectTab} />
  {/if}
</div>

<style>
  .compact-player {
    height: 100%;
    display: flex;
    flex-direction: column;
    color: var(--text);
  }

  .compact-error {
    flex: none;
    padding: 10px 14px;
    background: var(--phone-chrome);
  }

  .compact-request {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red);
  }

  .compact-request-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;

    > p:last-child {
      margin: 0;
      color: var(--text-strong);
      font: 500 16px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      overflow-wrap: anywhere;
    }
  }

  .compact-section {
    position: relative;
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .compact-section[hidden] {
    display: none;
  }

  .compact-phone {
    background: var(--phone-screen);
  }

  .compact-stats {
    gap: 16px;
    padding: 12px;

    > :global(*) {
      flex: none;
    }
  }

  .compact-hint {
    margin: 0;
    color: var(--text-2);
    font: 400 13px/1.45 var(--font-text);
    text-align: center;
  }

  .compact-roll-scroll {
    min-height: 0;
    flex: 1;
    padding: 12px;

    /* on a low screen the pane keeps a few rows of the log and scrolls as a whole */
    > :global(.rolls-pane) {
      height: 100%;
      min-height: 420px;
    }
  }

  .compact-die {
    position: absolute;
    z-index: 2;
    inset: 0;
    background: color-mix(in srgb, var(--bg) 72%, transparent);
  }
</style>

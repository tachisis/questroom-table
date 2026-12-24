<script lang="ts">
  // The player's view for a smartphone: conversations, stats, the d20 and handouts. Behaviour: docs/smartphone.md
  import '../phone/phone.css'
  import '../table/table.css'
  import { onDestroy, untrack } from 'svelte'
  import { SOURCE_URL } from '../../../game/game.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable, initGameTable } from '../../stores/game-table.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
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
  import { loadD20Die, prefersReducedMotion } from '../table/dice.ts'
  import { ownRoll } from '../table/own-roll.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import CompactHandouts from './CompactHandouts.svelte'
  import { openCompactHistory, syncCompactHistory } from './history-entries.ts'

  interface Props {
    profileId: ProfileId
    onlogout: () => void
  }

  let { profileId, onlogout }: Props = $props()

  type Tab = 'messages' | 'contacts' | 'stats' | 'roll' | 'handouts'

  let section = $state<'phone' | 'stats' | 'roll' | 'handouts'>('phone')
  let handoutId = $state<string | null>(null)
  let handoutZoomed = $state(false)
  const assets = new TableAssetUrls()

  const playerName = $derived(profiles.nameOf(profileId))
  const request = $derived(gameTable.rollRequests[0])
  const chatOpen = $derived(section === 'phone' && phone.isOpen && phone.screen === 'chat')
  const handoutOpen = $derived(section === 'handouts' && !!handoutId)
  // Steps over the tabs, each with an entry of its own for the system «Back»
  const historyDepth = $derived(chatOpen ? 1 : handoutOpen ? (handoutZoomed ? 2 : 1) : 0)
  const currentTab = $derived<Tab>(
    section !== 'phone' ? section : phone.screen === 'contacts' ? 'contacts' : 'messages',
  )

  $effect(() => {
    if (section === 'stats') gameTable.markStatChangesSeen()
  })

  const tabs = $derived<BottomTab<Tab>[]>([
    { id: 'messages', icon: 'message', label: 'Переписки', count: phone.unreadCount(`player:${profileId}`) },
    { id: 'contacts', icon: 'person', label: 'Контакты' },
    { id: 'stats', icon: 'sliders', label: 'Показатели', count: gameTable.unseenStatChanges.length },
    { id: 'handouts', icon: 'document', label: 'Находки', count: handouts.fresh.length },
    { id: 'roll', icon: 'd20', label: 'Бросок', count: request ? 1 : 0 },
  ])

  // Untracked: the first reads look at the store's own state
  $effect(() => {
    const id = profileId
    return untrack(() => initGameTable(id))
  })

  $effect(ownRoll.open)

  // Ahead of the press of the button, but not before the player looks at it
  $effect(() => {
    if (section === 'roll' && !prefersReducedMotion()) loadD20Die().catch(() => {})
  })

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

  function leaveStep() {
    if (chatOpen) phone.showScreen('messages')
    else if (handoutZoomed) handoutZoomed = false
    else handoutId = null
  }

  $effect(() => untrack(() => openCompactHistory({ depth: () => historyDepth, leaveStep })))
  $effect(() => {
    void historyDepth
    untrack(syncCompactHistory)
  })

  onDestroy(() => {
    phone.close()
    assets.dispose()
  })

  function selectTab(tab: Tab) {
    handoutId = null
    handoutZoomed = false
    if (tab === 'stats' || tab === 'roll' || tab === 'handouts') {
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
        <SecondaryButton wide href={SOURCE_URL} target="_blank" rel="noreferrer" data-testid="compact-source">
          <Icon name="code" />Исходный код
        </SecondaryButton>
      </div>
    </section>
  {:else if section === 'handouts'}
    <section class="compact-section compact-phone" aria-label="Находки">
      <CompactHandouts {profileId} {assets} bind:openId={handoutId} bind:zoomed={handoutZoomed} />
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

  {#if !chatOpen && !handoutOpen}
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

  /* A smartphone on its side with the keyboard up: the message field matters most */
  @container compact-view (max-height: 280px) {
    .compact-error {
      padding: 4px 14px;
    }

    .compact-request {
      padding: 4px 14px;
    }

    .compact-request-text {
      > :global(.field-label) {
        display: none;
      }

      > p:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .compact-phone {
      :global(.phone-contact-offer) {
        display: none;
      }
    }
  }
</style>

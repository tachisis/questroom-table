<script lang="ts">
  // The player's view for a smartphone: conversations, stats, the d20 and handouts. Behaviour: docs/smartphone.md
  import '../phone/phone.css'
  import '../table/table.css'
  import { onDestroy, untrack } from 'svelte'
  import { SOURCE_URL } from '../../../game/game.ts'
  import { router } from '../../router/router.svelte.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import { MIN_H, MIN_W } from '../../viewport/viewport.svelte.ts'
  import PhoneScreens from '../phone/PhoneScreens.svelte'
  import TableCharacterPane from '../table/TableCharacterPane.svelte'
  import TableOwnDie from '../table/TableOwnDie.svelte'
  import TableRollsPane from '../table/TableRollsPane.svelte'
  import { loadD20Die, prefersReducedMotion } from '../table/dice.ts'
  import { ownRoll } from '../table/own-roll.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import CompactBar from './CompactBar.svelte'
  import CompactHandouts from './CompactHandouts.svelte'
  import CompactRequest from './CompactRequest.svelte'
  import { compactNav, useCompactSteps, type CompactTab } from './compact-nav.svelte.ts'

  interface Props {
    profileId: ProfileId
    onlogout: () => void
  }

  let { profileId, onlogout }: Props = $props()

  // The phone is one section of the screen; its lists are «Переписки» and «Контакты»
  const section = $derived(compactNav.tab === 'messages' ? 'phone' : compactNav.tab)
  let handoutId = $state<string | null>(null)
  let handoutZoomed = $state(false)
  const assets = new TableAssetUrls()

  const playerName = $derived(profiles.nameOf(profileId))
  const chatOpen = $derived(section === 'phone' && phone.isOpen && phone.screen === 'chat')
  const handoutOpen = $derived(section === 'handouts' && !!handoutId)
  const historyDepth = $derived(chatOpen ? 1 : handoutOpen ? (handoutZoomed ? 2 : 1) : 0)
  const currentTab = $derived(section === 'phone' && phone.screen === 'contacts' ? 'contacts' : compactNav.tab)
  const phoneList = $derived(section === 'phone' && (phone.screen === 'messages' || phone.screen === 'contacts'))
  const unread = $derived(phone.unreadCount(`player:${profileId}`))

  $effect(() => {
    if (section === 'stats') gameTable.markStatChangesSeen()
  })

  $effect(ownRoll.open)

  // Ahead of the press of the button, but not before the player looks at it
  $effect(() => {
    if (section === 'roll' && !prefersReducedMotion()) loadD20Die().catch(() => {})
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

  useCompactSteps(
    () => true,
    () => historyDepth,
    leaveStep,
  )

  onDestroy(() => {
    phone.close()
    assets.dispose()
  })

  function selectTab(tab: CompactTab) {
    handoutId = null
    handoutZoomed = false
    compactNav.tab = tab
    if (tab !== 'messages') return
    if (!phone.isOpen) phone.open({ owner: `player:${profileId}` })
    phone.showScreen('messages')
  }
</script>

<div class="compact-player" data-testid="compact-player" data-tab={currentTab}>
  {#if gameTable.errorMessage}
    <div class="compact-error">
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="table-error">
        {gameTable.errorMessage}
      </StatusMessage>
    </div>
  {/if}
  {#if section !== 'roll'}<CompactRequest onopen={() => selectTab('roll')} />{/if}

  {#if section === 'phone'}
    <section class="compact-section compact-phone" aria-label="Телефон персонажа">
      {#if phoneList}
        <div class="compact-phone-lists">
          <TabButton
            selected={phone.screen === 'messages'}
            aria-pressed={phone.screen === 'messages'}
            count={unread || undefined}
            data-testid="compact-phone-messages"
            onclick={() => phone.showScreen('messages')}
          >
            Переписки
          </TabButton>
          <TabButton
            selected={phone.screen === 'contacts'}
            aria-pressed={phone.screen === 'contacts'}
            data-testid="compact-phone-contacts"
            onclick={() => phone.showScreen('contacts')}
          >
            Контакты
          </TabButton>
        </div>
      {/if}
      {#if phone.isOpen}<PhoneScreens {assets} ownerLabel="Телефон · {playerName}" hideTabs />{/if}
    </section>
  {:else if section === 'stats'}
    <section class="compact-section compact-stats table-scroll" aria-label="Показатели">
      <TableCharacterPane isMaster={false} {profileId} {assets} compact />
    </section>
  {:else if section === 'more'}
    <section class="compact-section compact-more table-scroll" aria-label="Ещё">
      <nav class="table-pane compact-more-sections" aria-label="Остальные разделы">
        <SecondaryButton wide data-testid="compact-section-characters" onclick={() => router.navigateTo('characters')}>
          <Icon name="person" />Персонажи
        </SecondaryButton>
        <SecondaryButton wide data-testid="compact-section-materials" onclick={() => router.navigateTo('materials')}>
          <Icon name="document" />Материалы
        </SecondaryButton>
      </nav>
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

  <CompactBar {profileId} onselect={selectTab} />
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

  .compact-phone-lists {
    flex: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 10px 14px;
    background: var(--phone-chrome);
  }

  /* The switch above already names the list */
  .compact-phone-lists ~ :global(.phone-header) {
    display: none;
  }

  .compact-stats,
  .compact-more {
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

    .compact-phone-lists {
      display: none;
    }

    .compact-phone {
      :global(.phone-contact-offer) {
        display: none;
      }
    }
  }
</style>

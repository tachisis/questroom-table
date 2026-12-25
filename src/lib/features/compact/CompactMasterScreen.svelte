<script lang="ts">
  // The master's view for a smartphone: the conversations of the anonym and the NPCs, and «Ещё». «Персонажи» and
  // «Материалы» are sections of their own, from the same bar. Behaviour: docs/smartphone.md
  import '../phone/phone.css'
  import '../table/table.css'
  import './compact.css'
  import { onDestroy, untrack } from 'svelte'
  import { SOURCE_URL } from '../../../game/game.ts'
  import { router } from '../../router/router.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { MIN_H, MIN_W } from '../../viewport/viewport.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import CompactBar from './CompactBar.svelte'
  import CompactPhone from './CompactPhone.svelte'
  import { compactNav, useCompactSteps, type CompactTab } from './compact-nav.svelte.ts'

  let { onlogout }: { onlogout: () => void } = $props()

  const assets = new TableAssetUrls()
  const isMore = $derived(compactNav.tab === 'more')
  // A conversation and a new message take the whole screen
  const stepOpen = $derived(!isMore && phone.isOpen && (phone.screen === 'chat' || phone.screen === 'compose'))

  // The phone is open for as long as its tab is. App may close it from outside: after a window that has just become
  // small, for example
  $effect(() => {
    if (isMore) untrack(() => phone.close())
    else if (!phone.isOpen && phone.profileId === 'master') untrack(() => phone.open({ owner: 'master' }))
  })

  useCompactSteps(
    () => true,
    () => (stepOpen ? 1 : 0),
    () => phone.showScreen('messages'),
  )

  onDestroy(() => {
    phone.close()
    assets.dispose()
  })

  function selectTab(tab: CompactTab) {
    if (tab === 'characters' || tab === 'materials') {
      router.navigateTo(tab)
      return
    }
    compactNav.tab = tab
    if (tab !== 'messages') return
    if (!phone.isOpen) phone.open({ owner: 'master' })
    phone.showScreen('messages')
  }
</script>

<div class="compact-player" data-testid="compact-master" data-tab={isMore ? 'more' : 'messages'}>
  {#if isMore}
    <section class="compact-section compact-more table-scroll" aria-label="Ещё">
      <div class="table-pane">
        <p class="compact-hint">
          Стол, «Редактор сцен», «Игроки» и правка записей открываются на экране от {MIN_W} × {MIN_H} px: на компьютере или
          большом планшете.
        </p>
        <SecondaryButton wide data-testid="logout-button" onclick={onlogout}>
          <Icon name="logout" />Выйти
        </SecondaryButton>
        <SecondaryButton wide href={SOURCE_URL} target="_blank" rel="noreferrer" data-testid="compact-source">
          <Icon name="code" />Исходный код
        </SecondaryButton>
      </div>
    </section>
  {:else}
    <CompactPhone
      {assets}
      label="Телефон мастера"
      ownerLabel="Телефон мастера"
      unread={phone.unreadCount('master')}
      canCompose
    />
  {/if}

  <CompactBar profileId="master" onselect={selectTab} />
</div>

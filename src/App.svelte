<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { auth, initAuth, initProfileList } from './lib/stores/auth.svelte.ts'
  import { gameTable, initGameTable } from './lib/stores/game-table.svelte.ts'
  import { handouts, initHandouts } from './lib/stores/handouts.svelte.ts'
  import { initPhone, phone } from './lib/stores/phone.svelte.ts'
  import { initPresence } from './lib/stores/presence.svelte.ts'
  import { profiles } from './lib/stores/profiles.svelte.ts'
  import { initRouter, router } from './lib/router/router.svelte.ts'
  import { isWindowTooSmall } from './lib/viewport/viewport.svelte.ts'
  import AboutScreen from './lib/features/about/AboutScreen.svelte'
  import LoginScreen from './lib/features/login/LoginScreen.svelte'
  import SceneEditorScreen from './lib/features/scene-editor/SceneEditorScreen.svelte'
  import SceneEditorTableBar from './lib/features/scene-editor/SceneEditorTableBar.svelte'
  import InnerLayout from './lib/layout/InnerLayout.svelte'
  import CompactLayout from './lib/layout/CompactLayout.svelte'
  import CharactersScreen from './lib/features/characters/CharactersScreen.svelte'
  import CompactBar from './lib/features/compact/CompactBar.svelte'
  import CompactMasterScreen from './lib/features/compact/CompactMasterScreen.svelte'
  import CompactPlayerScreen from './lib/features/compact/CompactPlayerScreen.svelte'
  import CompactRequest from './lib/features/compact/CompactRequest.svelte'
  import { compactNav, type CompactTab } from './lib/features/compact/compact-nav.svelte.ts'
  import MaterialsScreen from './lib/features/materials/MaterialsScreen.svelte'
  import PlayersScreen from './lib/features/players/PlayersScreen.svelte'
  import HandoutDialog from './lib/features/handouts/HandoutDialog.svelte'
  import HandoutNotification from './lib/features/handouts/HandoutNotification.svelte'
  import PhoneLayer from './lib/features/phone/PhoneLayer.svelte'
  import TableScreen from './lib/features/table/TableScreen.svelte'
  import TableSceneLine from './lib/features/table/TableSceneLine.svelte'

  let sectionVersion = $state(0)

  onMount(() => {
    const unsubscribeAuth = initAuth()
    const unsubscribeRouter = initRouter({
      canAccessMasterOnly: () => (auth.profileId ? auth.profileId === 'master' : null),
    })
    return () => {
      unsubscribeAuth()
      unsubscribeRouter()
    }
  })

  // The participant whose section is on the screen; null on the login screen
  // The page «О проекте» is not a section: whoever reads it is not «в сети» and runs nothing of the table
  const isAbout = $derived(router.route === 'about')
  const presentProfileId = $derived(
    auth.status === 'signed-in' && !auth.entryPending && !isAbout ? auth.profileId : null,
  )

  // Presence, the phone, handouts and the list of players work in every inner section, not only on the table. Untracked: they read their own state
  $effect(() => {
    const id = presentProfileId
    if (!id) return
    return untrack(() => {
      const stopProfileList = initProfileList(id)
      const stopPresence = initPresence(id)
      const stopPhone = initPhone(id)
      const stopHandouts = initHandouts(id)
      return () => {
        stopHandouts()
        stopPhone()
        stopPresence()
        stopProfileList()
      }
    })
  })

  const phoneAvailable = $derived(!isWindowTooSmall() && auth.connectionError === null)
  $effect(() => {
    void router.route
    void phoneAvailable
    untrack(() => {
      phone.close()
      handouts.closeViewer()
    })
  })

  // Players leave master-only addresses; wait for the profile so the master is not sent away before the check
  $effect(() => {
    if (auth.status === 'signed-in' && auth.profileId && auth.profileId !== 'master' && router.masterOnly)
      router.replaceRoute('table')
  })

  // Through the leave guard: the scene editor asks about unsaved edits before the session ends
  function logout() {
    router.confirmLeave(async () => {
      router.replaceRoute('table')
      try {
        await auth.signOut()
      } catch (error) {
        console.error(error)
      }
    })
  }

  // A small screen has a reduced view of docs/smartphone.md. The master's other sections are for a big window only:
  // there InnerLayout shows its notice and keeps what was typed
  const isMasterOnlySection = $derived(router.route === 'scene-editor' || router.route === 'players')
  const compactProfileId = $derived(
    isWindowTooSmall() && !isAbout && !(auth.profileId === 'master' && isMasterOnlySection) ? auth.profileId : null,
  )
  const compactPlayerId = $derived(compactProfileId === 'master' ? null : compactProfileId)
  // A saved address of such a section must not leave the master of a smartphone at the notice
  let hasBeenBig = false
  $effect(() => {
    if (!isWindowTooSmall()) hasBeenBig = true
    else if (!hasBeenBig && auth.profileId === 'master' && isMasterOnlySection) router.replaceRoute('table')
  })
  // «Персонажи» and «Материалы» are the same screens as in a big window, without its header
  const compactSection = $derived(
    compactProfileId !== null && (router.route === 'materials' || router.route === 'characters'),
  )
  // The counters of the bar and the request of a roll work over a section too. Untracked: the first reads look at
  // the store's own state
  $effect(() => {
    const id = compactPlayerId
    if (!id) return
    return untrack(() => initGameTable(id))
  })
  // Dice of others do not fall on a smartphone, and must not fall later on the table either
  $effect(() => {
    if (compactPlayerId && gameTable.arrivedRoll) gameTable.dismissArrivedRoll()
  })
  $effect(() => {
    void auth.profileId
    untrack(compactNav.reset)
  })

  // While the screen of a smartphone is off, events do not arrive
  function refreshWhenVisible() {
    if (!compactProfileId || document.visibilityState !== 'visible') return
    if (compactPlayerId) gameTable.refresh()
    phone.refresh()
  }

  function openCompactTab(tab: CompactTab) {
    if (tab === 'characters' || tab === 'materials') {
      router.navigateTo(tab)
      return
    }
    compactNav.tab = tab
    router.navigateTo('table')
  }

  const isSceneEditor = $derived(router.route === 'scene-editor' && auth.profileId === 'master')
  async function retrySession() {
    await auth.verifySession()
    if (!auth.connectionError && auth.status === 'signed-in') sectionVersion += 1
  }
</script>

<svelte:document onvisibilitychange={refreshWhenVisible} />

{#if isAbout}
  <AboutScreen />
{:else if auth.status === 'checking'}
  <main class="app" aria-hidden="true">
    <div class="scene-image"></div>
    <div class="scene-layer vignette"></div>
  </main>
{:else if auth.status === 'signed-out' || auth.entryPending}
  <LoginScreen />
{:else}
  {#if compactProfileId && !compactSection}
    <CompactLayout connectionLost={auth.connectionError !== null} onretry={retrySession}>
      {#key `${compactProfileId}-${sectionVersion}`}
        {#if compactProfileId === 'master'}
          <CompactMasterScreen onlogout={logout} />
        {:else}
          <CompactPlayerScreen profileId={compactProfileId} onlogout={logout} />
        {/if}
      {/key}
    </CompactLayout>
  {/if}
  <!-- Stays under the compact view: a turned tablet loses neither the typed text nor the place in the section.
       A section of the smartphone view is this one too -->
  <InnerLayout
    isReplaced={compactProfileId !== null && !compactSection}
    compact={compactSection ? { top: compactTop, bottom: compactBottom } : undefined}
    profileName={auth.profileId ? profiles.nameOf(auth.profileId) || undefined : undefined}
    isMaster={auth.profileId === 'master'}
    activeRoute={router.route}
    connectionLost={auth.connectionError !== null}
    onlogout={logout}
    onretry={retrySession}
    footer={router.route === 'table' ? tableFooter : isSceneEditor ? sceneEditorFooter : undefined}
  >
    {#key `${router.route}-${sectionVersion}`}
      {#if router.route === 'table'}
        <TableScreen />
      {:else if router.route === 'materials' && auth.profileId}
        {#key auth.profileId}
          <MaterialsScreen profileId={auth.profileId} />
        {/key}
      {:else if router.route === 'characters' && auth.profileId}
        {#key auth.profileId}
          <CharactersScreen profileId={auth.profileId} />
        {/key}
      {:else if router.route === 'scene-editor' && auth.profileId === 'master'}
        <SceneEditorScreen />
      {:else if router.route === 'players' && auth.profileId === 'master'}
        <PlayersScreen />
      {/if}
    {/key}
  </InnerLayout>
  <PhoneLayer available={phoneAvailable}>
    {#if auth.profileId && auth.profileId !== 'master'}<HandoutNotification />{/if}
  </PhoneLayer>
  {#if auth.profileId && handouts.viewer}<HandoutDialog profileId={auth.profileId} />{/if}
{/if}

{#snippet compactTop()}
  {#if compactPlayerId}<CompactRequest onopen={() => openCompactTab('roll')} />{/if}
{/snippet}

{#snippet compactBottom()}
  {#if compactProfileId}<CompactBar profileId={compactProfileId} inSection onselect={openCompactTab} />{/if}
{/snippet}

{#snippet tableFooter()}
  <TableSceneLine />
{/snippet}

{#snippet sceneEditorFooter()}
  <SceneEditorTableBar />
{/snippet}

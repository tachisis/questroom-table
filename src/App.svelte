<script lang="ts">
  import { onMount } from 'svelte'
  import { auth, initAuth } from './lib/stores/auth.svelte.ts'
  import { initRouter, router } from './lib/router/router.svelte.ts'
  import { NAMES } from './lib/auth/profiles.ts'
  import LoginScreen from './lib/features/login/LoginScreen.svelte'
  import SceneEditorScreen from './lib/features/scene-editor/SceneEditorScreen.svelte'
  import SceneEditorTableBar from './lib/features/scene-editor/SceneEditorTableBar.svelte'
  import { sceneEditorTableStatus } from './lib/features/scene-editor/table-status.svelte.ts'
  import InnerLayout from './lib/layout/InnerLayout.svelte'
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

  const isSceneEditor = $derived(router.route === 'scene-editor' && auth.profileId === 'master')
  const sceneEditorTableLink = $derived(
    isSceneEditor && sceneEditorTableStatus.loaded
      ? {
          live: !!sceneEditorTableStatus.activeTitle,
          title: sceneEditorTableStatus.activeTitle
            ? `На столе: «${sceneEditorTableStatus.activeTitle}»`
            : 'Стол пуст: сцена не запущена',
        }
      : undefined,
  )

  async function retrySession() {
    await auth.verifySession()
    if (!auth.connectionError && auth.status === 'signed-in') sectionVersion += 1
  }
</script>

{#if auth.status === 'checking'}
  <main class="app" aria-hidden="true">
    <div class="scene-image"></div>
    <div class="scene-layer vignette"></div>
  </main>
{:else if auth.status === 'signed-out' || auth.entryPending}
  <LoginScreen />
{:else}
  <InnerLayout
    profileName={auth.profileId ? NAMES[auth.profileId] : undefined}
    isMaster={auth.profileId === 'master'}
    activeRoute={router.route}
    connectionLost={auth.connectionError !== null}
    onlogout={logout}
    onretry={retrySession}
    tableLink={sceneEditorTableLink}
    footer={isSceneEditor ? sceneEditorFooter : router.route === 'table' ? tableFooter : undefined}
  >
    {#key `${router.route}-${sectionVersion}`}
      {#if router.route === 'table'}
        <TableScreen />
      {:else if router.route === 'scene-editor' && auth.profileId === 'master'}
        <SceneEditorScreen />
      {/if}
    {/key}
  </InnerLayout>
{/if}

{#snippet sceneEditorFooter()}
  <SceneEditorTableBar />
{/snippet}

{#snippet tableFooter()}
  <TableSceneLine />
{/snippet}

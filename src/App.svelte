<script lang="ts">
  import { auth, initAuth } from './lib/stores/auth.svelte.ts'
  import { initRouter, router, type Route } from './lib/router/router.svelte.ts'
  import { NAMES } from './lib/auth/profiles.ts'
  import LoginScreen from './lib/features/login/LoginScreen.svelte'
  import InnerLayout from './lib/layout/InnerLayout.svelte'
  import TableScreen from './lib/features/table/TableScreen.svelte'

  let sectionVersion = $state(0)

  $effect(() => {
    const unsubscribeAuth = initAuth()
    const unsubscribeRouter = initRouter()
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

  async function logout() {
    router.navigateTo('table')
    try {
      await auth.signOut()
    } catch (error) {
      console.error(error)
    }
  }

  async function retrySession() {
    await auth.verifySession()
    if (!auth.connectionError && auth.status === 'signed-in') sectionVersion += 1
  }

  const sectionForRoute = (route: Route) => route === 'table'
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
  >
    {#if sectionForRoute(router.route)}
      {#key sectionVersion}
        <TableScreen />
      {/key}
    {/if}
  </InnerLayout>
{/if}

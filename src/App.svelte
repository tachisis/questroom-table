<script>
  import { supabase } from './lib/supabase.js'
  import { isWindowTooSmall } from './lib/viewport.svelte.js'
  import LoginScreen from './lib/LoginScreen.svelte'
  import SceneLayout from './lib/SceneLayout.svelte'
  import TableScreen from './lib/TableScreen.svelte'

  let inTable = $state(false)

  // «Выйти», an expired or revoked session — back to the login screen from anywhere
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') inTable = false
  })
</script>

{#if !inTable}
  <LoginScreen onenter={() => (inTable = true)} />
{:else if isWindowTooSmall()}
  <SceneLayout />
{:else}
  <TableScreen />
{/if}

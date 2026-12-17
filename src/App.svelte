<script lang="ts">
  import { supabase } from './lib/supabase/client.ts'
  import LoginScreen from './lib/features/login/LoginScreen.svelte'
  import InnerLayout from './lib/layout/InnerLayout.svelte'
  import TableScreen from './lib/features/table/TableScreen.svelte'

  let inTable = $state(false)

  // «Выйти», an expired or revoked session — back to the login screen from anywhere
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') inTable = false
  })
</script>

{#if !inTable}
  <LoginScreen onenter={() => (inTable = true)} />
{:else}
  <InnerLayout onlogout={() => supabase.auth.signOut({ scope: 'local' })}>
    <TableScreen />
  </InnerLayout>
{/if}

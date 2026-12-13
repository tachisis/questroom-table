<script>
  import { supabase } from './lib/supabase.js'
  import { isSmall } from './lib/viewport.svelte.js'
  import Login from './lib/Login.svelte'
  import Shell from './lib/Shell.svelte'
  import Table from './lib/Table.svelte'

  let inTable = $state(false)

  // «Выйти», an expired or revoked session — back to the login screen from anywhere
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') inTable = false
  })
</script>

{#if !inTable}
  <Login onenter={() => (inTable = true)} />
{:else if isSmall()}
  <Shell />
{:else}
  <Table />
{/if}

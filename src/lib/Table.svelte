<script>
  // ponytail: placeholder table, just enough to test enter/exit. Real table (presence list) comes next.
  import { supabase } from './supabase.js'
  import Panel from './Panel.svelte'
  import Button from './Button.svelte'
</script>

<main class="app">
  <div class="jit" aria-hidden="true"><div class="bg"></div></div>
  <div class="fx shade" aria-hidden="true"></div>
  <div class="stage">
    <Panel>
      <h2 class="title">Стол</h2>
      <p class="sub">Здесь будет игровой стол.</p>
      <!-- local scope: the same profile stays signed in on other devices -->
      <Button onclick={() => supabase.auth.signOut({ scope: 'local' })}>Выйти</Button>
    </Panel>
  </div>
</main>

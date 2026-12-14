<script>
  // ponytail: placeholder table, just enough to test enter/exit. Real table (presence list) comes next.
  import { supabase } from './supabase.js'
  import DialogPanel from './DialogPanel.svelte'
  import PrimaryButton from './PrimaryButton.svelte'
</script>

<main class="app">
  <div class="jit" aria-hidden="true"><div class="bg"></div></div>
  <div class="fx shade" aria-hidden="true"></div>
  <div class="stage">
    <DialogPanel>
      <h2 class="title">Стол</h2>
      <p class="sub">Здесь будет игровой стол.</p>
      <!-- local scope: the same profile stays signed in on other devices -->
      <PrimaryButton onclick={() => supabase.auth.signOut({ scope: 'local' })}>Выйти</PrimaryButton>
    </DialogPanel>
  </div>
</main>

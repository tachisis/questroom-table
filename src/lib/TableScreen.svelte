<script>
  // ponytail: placeholder table, just enough to test enter/exit. Real table (presence list) comes next.
  import { supabase } from './supabase.js'
  import DialogPanel from './DialogPanel.svelte'
  import PrimaryButton from './PrimaryButton.svelte'
</script>

<main class="app">
  <div class="camera-shake" aria-hidden="true"><div class="scene-image"></div></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>
  <div class="stage">
    <DialogPanel>
      <h2 class="dialog-title">Стол</h2>
      <p class="dialog-text">Здесь будет игровой стол.</p>
      <!-- local scope: the same profile stays signed in on other devices -->
      <PrimaryButton onclick={() => supabase.auth.signOut({ scope: 'local' })}>Выйти</PrimaryButton>
    </DialogPanel>
  </div>
</main>

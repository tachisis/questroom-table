<script>
  // ponytail: placeholder table, just enough to test enter/exit. Real table (presence list) comes next.
  import { supabase } from './supabase.js'
  import DialogPanel from './DialogPanel.svelte'
  import TableHeader from './TableHeader.svelte'
</script>

<main class="app">
  <TableHeader onlogout={() => supabase.auth.signOut({ scope: 'local' })} />
  <div class="camera-shake" aria-hidden="true"><div class="scene-image"></div></div>
  <div class="scene-layer vignette" aria-hidden="true"></div>
  <div class="stage">
    <DialogPanel>
      <h2 class="dialog-title">Стол</h2>
      <p class="dialog-text">блаблаблабла</p>
    </DialogPanel>
  </div>
</main>

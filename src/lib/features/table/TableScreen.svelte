<script lang="ts">
  // Placeholder for the table content; the page shell belongs to InnerLayout.
  import DialogPanel from '../../ui/DialogPanel.svelte'
</script>

<section class="table-screen" aria-labelledby="table-title">
  <DialogPanel>
    <h2 id="table-title" class="dialog-title">Стол</h2>
    <p class="dialog-text">Здесь будет содержимое стола</p>
  </DialogPanel>
</section>

<style>
  .table-screen {
    display: grid;
    width: 100%;
    height: 100%;
    place-items: center;
  }
</style>

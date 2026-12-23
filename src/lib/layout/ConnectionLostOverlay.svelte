<script lang="ts">
  // «Нет связи с сервером» over the content of a layout; the parent is positioned
  import DialogPanel from '../ui/DialogPanel.svelte'
  import Icon from '../ui/Icon.svelte'
  import PrimaryButton from '../ui/PrimaryButton.svelte'

  let { onretry }: { onretry: () => Promise<void> } = $props()
  let retrying = $state(false)

  async function retryConnection() {
    retrying = true
    try {
      await onretry()
    } finally {
      retrying = false
    }
  }
</script>

<div class="connection-overlay" role="alert" data-testid="connection-overlay">
  <DialogPanel err>
    <h2 class="dialog-title">Нет связи с сервером</h2>
    <p class="dialog-text">Проверь интернет и попробуй ещё раз.</p>
    <PrimaryButton size="medium" loading={retrying} disabled={retrying} onclick={retryConnection}>
      <span>Повторить</span><Icon name="retry" />
    </PrimaryButton>
  </DialogPanel>
</div>

<style>
  .connection-overlay {
    position: absolute;
    z-index: 5;
    inset: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 72%, transparent);
  }
</style>

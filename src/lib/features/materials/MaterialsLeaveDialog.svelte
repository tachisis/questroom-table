<script lang="ts">
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { LeaveGuard } from './leave-guard.svelte.ts'

  let { guard, text = 'Тексты в форме изменились. Сохранить их?' }: { guard: LeaveGuard; text?: string } = $props()
  let dialog = $state<HTMLDialogElement>()

  $effect(() => dialog?.showModal())
</script>

<dialog
  class="materials-leave-dialog"
  aria-labelledby="materials-leave-title"
  data-testid="materials-leave-dialog"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault()
    if (!guard.saving) guard.stay()
  }}
>
  <DialogPanel>
    <h2 id="materials-leave-title" class="dialog-title">Правки не сохранены</h2>
    <p class="dialog-text">{text}</p>
    <div>
      <PrimaryButton data-testid="materials-leave-save" disabled={guard.saving} onclick={() => void guard.save()}>
        <span>Сохранить</span>
      </PrimaryButton>
      <SecondaryButton
        tone="danger"
        data-testid="materials-leave-discard"
        disabled={guard.saving}
        onclick={() => guard.discard()}
      >
        Отменить изменения
      </SecondaryButton>
      <SecondaryButton data-testid="materials-leave-stay" disabled={guard.saving} onclick={() => guard.stay()}>
        Остаться
      </SecondaryButton>
    </div>
  </DialogPanel>
</dialog>

<style>
  .materials-leave-dialog {
    max-width: calc(100% - 24px);
    margin: auto;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);

    div {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
  }

  .materials-leave-dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }
</style>

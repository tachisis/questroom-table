<!--
@component
Modal question about unsaved edits: «Сохранить», «Отменить изменения» and «Остаться». `changes` lists what was edited, `error` paints the panel red after a failed save. Escape means «Остаться». It opens as soon as it is mounted, so render it only while the question stands.

**Use for:** leaving a form or an editor with edits that do not save themselves.

**Not for:** a second press before deleting (ConfirmButton); a window with content over a section (OverlayDialog).
-->

<script lang="ts">
  import DialogPanel from './DialogPanel.svelte'
  import PrimaryButton from './PrimaryButton.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  interface Props {
    text: string
    /** What was edited, one line each */
    changes?: string[]
    error?: boolean
    /** Saving was asked here: nothing else can be pressed until it ends */
    saving?: boolean
    saveDisabled?: boolean
    discardDisabled?: boolean
    onsave: () => void
    ondiscard: () => void
    onstay: () => void
  }

  let {
    text,
    changes = [],
    error = false,
    saving = false,
    saveDisabled = false,
    discardDisabled = false,
    onsave,
    ondiscard,
    onstay,
  }: Props = $props()

  const id = $props.id()
  let dialog = $state<HTMLDialogElement>()

  $effect(() => dialog?.showModal())
</script>

<dialog
  class="leave-dialog"
  aria-labelledby="{id}-title"
  aria-describedby="{id}-text"
  data-testid="leave-dialog"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault()
    if (!saving) onstay()
  }}
  onclose={() => {
    // Chrome closes on a repeated Escape despite preventDefault: the question still stands while this is mounted
    if (dialog?.isConnected) dialog.showModal()
  }}
>
  <DialogPanel err={error}>
    <h2 id="{id}-title" class="dialog-title">Правки не сохранены</h2>
    <p id="{id}-text" class="dialog-text">{text}</p>
    {#if changes.length}
      <ul class="leave-dialog-changes" data-testid="leave-dialog-changes">
        {#each changes as change (change)}<li>{change}</li>{/each}
      </ul>
    {/if}
    <div class="leave-dialog-actions">
      <PrimaryButton
        data-testid="leave-dialog-save"
        loading={saving}
        disabled={saving || saveDisabled}
        onclick={onsave}
      >
        <span>Сохранить</span>
      </PrimaryButton>
      <SecondaryButton
        tone="danger"
        data-testid="leave-dialog-discard"
        disabled={saving || discardDisabled}
        onclick={ondiscard}
      >
        Отменить изменения
      </SecondaryButton>
      <SecondaryButton data-testid="leave-dialog-stay" disabled={saving} onclick={onstay}>Остаться</SecondaryButton>
    </div>
  </DialogPanel>
</dialog>

<style>
  .leave-dialog {
    max-width: calc(100% - 24px);
    margin: auto;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);

    .leave-dialog-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
  }

  .leave-dialog-changes {
    margin: 0;
    padding: 12px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    font: 400 13px/1.6 var(--font-mono);
    list-style: none;

    li::before {
      color: var(--text-muted);
      content: '— ';
    }
  }

  .leave-dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }
</style>

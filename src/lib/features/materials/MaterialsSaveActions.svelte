<script lang="ts" generics="Fields extends object">
  // The end of a form that saves itself: what is wrong or missing, the way out and the button with the state of the save
  import SaveButton from '../../ui/SaveButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { Autosave } from './autosave.svelte.ts'

  interface Props {
    form: Autosave<Fields>
    // «materials»: the start of the test ids
    name: string
    onclose: () => void
  }
  let { form, name, onclose }: Props = $props()
  const hint = $derived(form.missing || form.unfinished)
</script>

{#if form.error && form.isDirty}
  <StatusMessage tone="error" icon="alert" role="alert" data-testid="{name}-form-error">{form.error}</StatusMessage>
{:else if hint}
  <StatusMessage data-testid="{name}-form-missing">{hint}</StatusMessage>
{/if}
<div class="save-actions">
  {#if form.isNew}
    <SecondaryButton
      data-testid="{name}-cancel"
      disabled={form.saving}
      onclick={() => {
        form.discard()
        onclose()
      }}
    >
      Отмена
    </SecondaryButton>
  {:else}
    <SecondaryButton data-testid="{name}-cancel" onclick={onclose}>Закрыть</SecondaryButton>
  {/if}
  <SaveButton
    primary={form.isNew}
    state={form.state}
    disabled={!form.canSave}
    data-testid="{name}-save"
    onsave={() => void form.save()}
  />
</div>

<style>
  .save-actions {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    margin-left: auto;
  }
</style>

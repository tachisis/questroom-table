<!--
@component
A player saves an unknown number under any name, renames it or takes it out of the contacts.

**Use for:** the phone only.

**Not for:** other forms (TextInput and SaveButton).
-->

<script lang="ts">
  import { onMount } from 'svelte'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TextInput from '../../ui/TextInput.svelte'

  interface Props {
    /** Empty: the number is not saved yet */
    savedName: string
    /** What was typed before the form left the screen with the window */
    draft?: string
    ondraft?: (name: string) => void
    /** An empty name removes the contact; false: not saved, the form stays open */
    onsave: (name: string) => Promise<boolean>
    onclose: () => void
  }

  let { savedName, draft, ondraft, onsave, onclose }: Props = $props()

  let form = $state<HTMLFormElement>()
  // The form opens with the saved name; a re-read must not overwrite what is being typed
  // svelte-ignore state_referenced_locally
  let name = $state(draft ?? savedName)
  let saving = $state(false)

  const canSave = $derived(!!name.trim() && name.trim() !== savedName && !saving)

  onMount(() => form?.querySelector('input')?.focus({ preventScroll: true }))

  async function save(value: string) {
    if (saving) return
    saving = true
    const saved = await onsave(value)
    saving = false
    // The conversation may have been left while the name was on its way
    if (saved && form?.isConnected) onclose()
  }

  // Esc closes the form and leaves the phone open
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    onclose()
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class="phone-contact-form"
  data-testid="phone-contact-form"
  bind:this={form}
  onkeydowncapture={closeOnEscape}
  onsubmit={(event) => {
    event.preventDefault()
    if (canSave) void save(name.trim())
  }}
>
  <FieldLabel as="label" for="phone-contact-name">Имя контакта</FieldLabel>
  <TextInput
    id="phone-contact-name"
    placeholder="Любое имя"
    maxlength={60}
    autocomplete="off"
    bind:value={name}
    oninput={(event) => ondraft?.(event.currentTarget.value)}
    data-testid="phone-contact-name"
  />
  <div class="phone-contact-form-actions">
    <SecondaryButton type="submit" disabled={!canSave} data-testid="phone-contact-save">Сохранить</SecondaryButton>
    <SecondaryButton onclick={onclose} data-testid="phone-contact-cancel">Отмена</SecondaryButton>
    {#if savedName}
      <ConfirmButton
        label="Удалить"
        question="Точно?"
        disabled={saving}
        data-testid="phone-contact-forget"
        onconfirm={() => void save('')}
      />
    {/if}
  </div>
</form>

<style>
  .phone-contact-form {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .phone-contact-form-actions {
    display: flex;
    gap: 8px;
  }
</style>

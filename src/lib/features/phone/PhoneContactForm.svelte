<script lang="ts">
  // A player saves an unknown number under any name, renames it or takes it out of the contacts
  import { onDestroy, onMount } from 'svelte'
  import type { PhoneParty } from '../../repositories/phone.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TextInput from '../../ui/TextInput.svelte'

  const CONFIRM_MS = 4000

  let { party, onclose }: { party: PhoneParty; onclose: () => void } = $props()

  let form = $state<HTMLFormElement>()
  // The form opens with the saved name; a re-read must not overwrite what is being typed
  // svelte-ignore state_referenced_locally
  let name = $state(party.name)
  let saving = $state(false)
  let confirming = $state(false)
  let confirmTimer: ReturnType<typeof setTimeout> | undefined

  onMount(() => form?.querySelector('input')?.focus({ preventScroll: true }))
  onDestroy(() => clearTimeout(confirmTimer))

  async function save(value: string) {
    if (saving) return
    saving = true
    const saved = await phone.saveContact(party.key, value)
    saving = false
    // The conversation may have been left while the name was on its way
    if (saved && form?.isConnected) onclose()
  }

  function pressRemove() {
    clearTimeout(confirmTimer)
    if (confirming) {
      void save('')
      return
    }
    confirming = true
    confirmTimer = setTimeout(() => (confirming = false), CONFIRM_MS)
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
    if (name.trim()) void save(name.trim())
  }}
>
  <FieldLabel as="label" for="phone-contact-name">Имя контакта</FieldLabel>
  <TextInput
    id="phone-contact-name"
    placeholder="Любое имя"
    maxlength={60}
    autocomplete="off"
    bind:value={name}
    data-testid="phone-contact-name"
  />
  <div class="phone-contact-form-actions">
    <SecondaryButton type="submit" disabled={!name.trim() || saving} data-testid="phone-contact-save">
      Сохранить
    </SecondaryButton>
    <SecondaryButton onclick={onclose} data-testid="phone-contact-cancel">Отмена</SecondaryButton>
    {#if party.name}
      <SecondaryButton
        tone={confirming ? 'confirm' : 'danger'}
        disabled={saving}
        data-testid="phone-contact-forget"
        data-confirm={confirming}
        onclick={pressRemove}
      >
        {confirming ? 'Точно?' : 'Удалить'}
      </SecondaryButton>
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

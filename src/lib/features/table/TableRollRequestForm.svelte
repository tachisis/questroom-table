<script lang="ts">
  // The master asks players to roll: whom and for what. Replaces the result and the log while it is open.
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import PlayerPicker from '../../ui/PlayerPicker.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TableRollLabelField from './TableRollLabelField.svelte'
  import { RollLabelDraft } from './own-roll.svelte.ts'

  let { onclose }: { onclose: () => void } = $props()

  let excluded = $state<ProfileId[]>([])
  const labelDraft = new RollLabelDraft()
  const label = $derived(labelDraft.label)
  let sending = $state(false)
  const recipients = $derived(profiles.playerIds.filter((id) => !excluded.includes(id)))

  async function sendRequest(event: SubmitEvent) {
    event.preventDefault()
    if (!label || !recipients.length || sending) return
    sending = true
    const sent = await gameTable.requestRolls(recipients, label)
    sending = false
    if (sent) onclose()
  }

  // Esc closes the form, not the photo or the master panel behind it
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    onclose()
  }

  // Esc and Tab work from the form at once; the focus goes back to where it was, if it is still here
  function holdFocus(form: HTMLElement) {
    const opener = document.activeElement
    form.focus()
    return {
      destroy() {
        // While the request was being sent, the master may have started typing somewhere else
        const active = document.activeElement
        const isFocusLost = !active || active === document.body || form.contains(active)
        if (isFocusLost && opener instanceof HTMLElement) opener.focus()
      },
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class="roll-request-form"
  aria-label="Запрос броска"
  data-testid="roll-request-form"
  onsubmit={sendRequest}
  onkeydown={closeOnEscape}
  tabindex="-1"
  use:holdFocus
>
  <BlockTitle>Запрос броска</BlockTitle>
  <div class="roll-request-fields table-scroll" data-testid="roll-request-fields">
    <PlayerPicker
      players={profiles.players}
      title="Кому"
      chosen={recipients}
      onchange={(ids) => (excluded = profiles.playerIds.filter((id) => !ids.includes(id)))}
      itemTestId="roll-request-recipient"
    />
    <FieldLabel as="p"><span>На что</span></FieldLabel>
    <TableRollLabelField emptyLabel="Выбери подпись…" draft={labelDraft} disabled={sending} />
  </div>
  <PrimaryButton
    size="small"
    type="submit"
    disabled={!label || !recipients.length || sending}
    data-testid="roll-request-send"
  >
    {sending ? 'Отправляем…' : 'Запросить'}
  </PrimaryButton>
  <SecondaryButton onclick={onclose} data-testid="roll-request-close">Отмена</SecondaryButton>
</form>

<style>
  .roll-request-form {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    outline: none;

    > :global(:not(.roll-request-fields)) {
      flex: none;
    }
  }

  /* many players in a low window: the fields scroll, the buttons stay in sight */
  .roll-request-fields {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;

    /* room for the focus outline and the hover of a checkbox row, which the scroll box would cut */
    margin: -4px -8px;
    padding: 4px 8px;

    > :global(*) {
      flex: none;
    }
  }
</style>

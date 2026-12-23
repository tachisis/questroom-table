<script lang="ts">
  // The master asks players to roll: whom and for what. Replaces the result and the log while it is open.
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import type { RollLabel } from '../../repositories/game-table.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TableRollLabelField from './TableRollLabelField.svelte'

  let { onclose }: { onclose: () => void } = $props()

  // Everyone is asked at first, also when the list of players arrives later than the form opens
  let excluded = $state<ProfileId[]>([])
  let label = $state<RollLabel | null>(null)
  let sending = $state(false)
  const recipients = $derived(profiles.playerIds.filter((id) => !excluded.includes(id)))
  const everyoneSelected = $derived(recipients.length > 0 && recipients.length === profiles.playerIds.length)

  function toggleRecipient(id: ProfileId) {
    excluded = excluded.includes(id) ? excluded.filter((item) => item !== id) : [...excluded, id]
  }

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
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class="roll-request-form"
  aria-label="Запрос броска"
  data-testid="roll-request-form"
  onsubmit={sendRequest}
  onkeydown={closeOnEscape}
>
  <BlockTitle>Запрос броска</BlockTitle>
  <FieldLabel as="p"><span>Кому</span></FieldLabel>
  <div class="roll-request-players" role="group" aria-label="Кому">
    <TabButton
      selected={everyoneSelected}
      aria-pressed={everyoneSelected}
      data-testid="roll-request-recipient"
      data-profile-id="all"
      onclick={() => (excluded = everyoneSelected ? [...profiles.playerIds] : [])}
    >
      Все
    </TabButton>
    {#each profiles.playerIds as id (id)}
      <TabButton
        selected={recipients.includes(id)}
        aria-pressed={recipients.includes(id)}
        data-testid="roll-request-recipient"
        data-profile-id={id}
        onclick={() => toggleRecipient(id)}
      >
        {profiles.nameOf(id)}
      </TabButton>
    {/each}
  </div>
  <FieldLabel as="p"><span>На что</span></FieldLabel>
  <TableRollLabelField emptyLabel="Выбери подпись…" disabled={sending} onchange={(value) => (label = value)} />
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
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .roll-request-players {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>

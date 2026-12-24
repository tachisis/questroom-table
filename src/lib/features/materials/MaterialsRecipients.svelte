<script lang="ts">
  // The choice of players: under the buttons of an open handout, or under its row in the list
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'

  interface Props {
    title: string
    // One player at most, with «Ни у кого» when somebody is already chosen; otherwise any number, with «Все»
    single?: boolean
    initial: ProfileId[]
    // The button for this choice
    submitLabel: (ids: ProfileId[]) => string
    // Stands in the list instead of over the page
    inline?: boolean
    onsubmit: (ids: ProfileId[]) => void
    onclose: () => void
  }

  let { title, single = false, initial, submitLabel, inline = false, onsubmit, onclose }: Props = $props()
  const uid = $props.id()

  // What the master marks stays while the handout behind is read again
  // svelte-ignore state_referenced_locally
  const before = initial
  let chosen = $state.raw(before)
  const isEveryone = $derived(profiles.playerIds.length > 0 && profiles.playerIds.every((id) => chosen.includes(id)))
  const isUnchanged = $derived(single && chosen[0] === before[0])

  // Takes the focus, and gives it back to the button that opened it
  function holdFocus(node: HTMLElement) {
    const opener = document.activeElement
    node.querySelector('input')?.focus()
    node.scrollIntoView({ block: 'nearest' })
    return () => {
      if (
        opener instanceof HTMLElement &&
        (node.contains(document.activeElement) || document.activeElement === document.body)
      )
        opener.focus()
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class="materials-recipients"
  class:is-inline={inline}
  aria-labelledby="{uid}-title"
  data-testid="materials-recipients"
  onsubmit={(event) => {
    event.preventDefault()
    if (!isUnchanged) onsubmit(profiles.playerIds.filter((id) => chosen.includes(id)))
  }}
  onkeydown={(event) => {
    if (event.key !== 'Escape') return
    // The panel around it stays
    event.stopPropagation()
    onclose()
  }}
  {@attach holdFocus}
>
  <FieldLabel as="p" id="{uid}-title">{title}</FieldLabel>
  <div class="materials-recipients-list" role={single ? 'radiogroup' : 'group'} aria-labelledby="{uid}-title">
    {#if !single}
      <CheckboxField
        checked={isEveryone}
        data-testid="materials-recipient-all"
        onchange={() => (chosen = isEveryone ? [] : profiles.playerIds)}
      >
        Все
      </CheckboxField>
    {:else if before.length}
      <CheckboxField
        name={uid}
        checked={!chosen.length}
        data-testid="materials-recipient-none"
        onchange={() => (chosen = [])}
      >
        Ни у кого
      </CheckboxField>
    {/if}
    {#each profiles.players as player (player.id)}
      {@const isChosen = chosen.includes(player.id)}
      <CheckboxField
        name={single ? uid : undefined}
        checked={isChosen}
        data-testid="materials-recipient"
        data-profile-id={player.id}
        onchange={() => {
          if (single) chosen = [player.id]
          else chosen = isChosen ? chosen.filter((id) => id !== player.id) : [...chosen, player.id]
        }}
      >
        {player.name}
      </CheckboxField>
    {/each}
  </div>
  <div class="materials-recipients-actions">
    <SecondaryButton type="submit" data-testid="materials-recipients-save" disabled={isUnchanged}>
      {submitLabel(chosen)}
    </SecondaryButton>
    <SecondaryButton data-testid="materials-recipients-cancel" onclick={onclose}>Отмена</SecondaryButton>
  </div>
</form>

<style>
  .materials-recipients {
    position: absolute;
    z-index: 3;
    top: calc(100% + 10px);
    right: 0;
    width: 300px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: var(--surface-tile), var(--bg);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent),
      0 12px 32px var(--shadow-depth);
  }

  .materials-recipients.is-inline {
    position: static;
    grid-column: 1 / -1;
    width: auto;
    margin: 0 2px 8px 8px;
    padding: 12px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .materials-recipients-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 8px;
    margin: 0 -8px;

    :global(.checkbox-field-label) {
      overflow-wrap: anywhere;
    }
  }

  .materials-recipients-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>

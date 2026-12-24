<script lang="ts">
  // The choice of players: under the buttons of an open handout, or under its row in the list
  import { onDestroy } from 'svelte'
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
    // Not in the list: the thing is already theirs
    except?: ProfileId
    // Nothing to save while nobody is or was chosen
    needsChoice?: boolean
    // The button asks this after the first press and saves on the second
    question?: string
    // Stands in the list instead of over the page
    inline?: boolean
    onsubmit: (ids: ProfileId[]) => void
    onclose: () => void
  }

  let {
    title,
    single = false,
    initial,
    submitLabel,
    except,
    needsChoice = false,
    question,
    inline = false,
    onsubmit,
    onclose,
  }: Props = $props()
  const uid = $props.id()

  // What the master marks stays while the handout behind is read again
  // svelte-ignore state_referenced_locally
  const before = initial
  let chosen = $state.raw(before)
  const players = $derived(profiles.players.filter((player) => player.id !== except))
  const playerIds = $derived(players.map((player) => player.id))
  const isEveryone = $derived(playerIds.length > 0 && playerIds.every((id) => chosen.includes(id)))
  const isUnchanged = $derived((single && chosen[0] === before[0]) || (needsChoice && !chosen.length && !before.length))

  const QUESTION_MS = 4000
  let asking = $state(false)
  let askingTimer: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(askingTimer))
  // Another choice is another question
  $effect(() => {
    void chosen
    asking = false
  })

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isUnchanged) return
    clearTimeout(askingTimer)
    if (question && !asking) {
      asking = true
      askingTimer = setTimeout(() => (asking = false), QUESTION_MS)
      return
    }
    onsubmit(playerIds.filter((id) => chosen.includes(id)))
  }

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
  onsubmit={submit}
  onkeydown={(event) => {
    if (event.key !== 'Escape') return
    // The panel or the window around it stays
    event.stopPropagation()
    event.preventDefault()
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
        onchange={() => (chosen = isEveryone ? [] : playerIds)}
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
    {#each players as player (player.id)}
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
    <SecondaryButton
      type="submit"
      tone={asking ? 'confirm' : 'default'}
      data-testid="materials-recipients-save"
      disabled={isUnchanged}
    >
      {asking ? question : submitLabel(chosen)}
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

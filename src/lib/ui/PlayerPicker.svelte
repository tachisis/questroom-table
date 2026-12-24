<script lang="ts">
  // Whom an action goes to: any number of players, with «Все» on top, or exactly one (single).
  // Controlled: shows `chosen` and reports the new list.
  import CheckboxField from './CheckboxField.svelte'
  import FieldLabel from './FieldLabel.svelte'

  interface Props {
    players: { id: string; name: string }[]
    title: string
    chosen: string[]
    onchange: (ids: string[]) => void
    single?: boolean
    // With single: the first row, which chooses nobody
    noneLabel?: string
    // data-testid of every row; data-profile-id tells them apart: a player, 'all' or 'none'
    itemTestId?: string
  }

  let { players, title, chosen, onchange, single = false, noneLabel, itemTestId }: Props = $props()
  const uid = $props.id()

  const chosenCount = $derived(players.filter(({ id }) => chosen.includes(id)).length)
  const isEveryone = $derived(chosenCount > 0 && chosenCount === players.length)

  function choosePlayer(id: string) {
    if (single) onchange([id])
    else onchange(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id])
  }
</script>

<div class="player-picker" role={single ? 'radiogroup' : 'group'} aria-labelledby="{uid}-title">
  <FieldLabel as="p" id="{uid}-title">{title}</FieldLabel>
  <div class="player-picker-list">
    {#if !single}
      <CheckboxField
        size="small"
        checked={isEveryone}
        indeterminate={chosenCount > 0 && !isEveryone}
        disabled={!players.length}
        data-testid={itemTestId}
        data-profile-id="all"
        data-selected={isEveryone}
        onchange={() => onchange(isEveryone ? [] : players.map(({ id }) => id))}
      >
        Все
      </CheckboxField>
    {:else if noneLabel}
      <!-- By `chosen`, not by the count: a chosen player who left the game is not in the list, and is still somebody -->
      <CheckboxField
        size="small"
        name={uid}
        checked={!chosen.length}
        data-testid={itemTestId}
        data-profile-id="none"
        data-selected={!chosen.length}
        onchange={() => onchange([])}
      >
        {noneLabel}
      </CheckboxField>
    {/if}
    {#each players as { id, name } (id)}
      {@const selected = chosen.includes(id)}
      <CheckboxField
        size="small"
        name={single ? uid : undefined}
        checked={selected}
        data-testid={itemTestId}
        data-profile-id={id}
        data-selected={selected}
        onchange={() => choosePlayer(id)}
      >
        {name}
      </CheckboxField>
    {/each}
  </div>
</div>

<style>
  .player-picker {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* The boxes stand on the line of the title, the hover of a row goes 8 px beyond it */
  .player-picker-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 8px;
    margin: 0 -8px;
  }
</style>

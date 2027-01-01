<!--
@component
Whom an action goes to: any number of players with «Все» on top, or exactly one (`single`). Controlled: shows `chosen` and reports the new list.

**Use for:** every choice of players: a roll, stats, access to a material. Do not build rows of CheckboxField for players by hand.

**Not for:** other yes/no choices (CheckboxField); choosing one NPC (SelectField).
-->

<script lang="ts">
  import BlockTitle from './BlockTitle.svelte'
  import CheckboxField from './CheckboxField.svelte'
  import FieldLabel from './FieldLabel.svelte'

  interface Props {
    players: { id: string; name: string }[]
    title: string
    chosen: string[]
    onchange: (ids: string[]) => void
    single?: boolean
    /** With single: the first row, which chooses nobody */
    noneLabel?: string
    /** data-testid of every row; data-profile-id tells them apart: a player, 'all' or 'none' */
    itemTestId?: string
    /** A narrow block of its own: the title of a block and one column, two only for many players with short names */
    asBlock?: boolean
  }

  let { players, title, chosen, onchange, single = false, noneLabel, itemTestId, asBlock = false }: Props = $props()
  const uid = $props.id()

  const inPairs = $derived(players.length > 6 && players.every(({ name }) => name.length <= 7))
  const chosenCount = $derived(players.filter(({ id }) => chosen.includes(id)).length)
  const isEveryone = $derived(chosenCount > 0 && chosenCount === players.length)

  function choosePlayer(id: string) {
    if (single) onchange([id])
    else onchange(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id])
  }
</script>

<div class="player-picker" role={single ? 'radiogroup' : 'group'} aria-labelledby="{uid}-title">
  {#if asBlock}
    <BlockTitle as="h3" id="{uid}-title">{title}</BlockTitle>
  {:else}
    <FieldLabel as="p" id="{uid}-title">{title}</FieldLabel>
  {/if}
  <div class="player-picker-list" class:is-block={asBlock} class:is-paired={asBlock && inPairs}>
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

    /* «Все» or «Ни у кого» is not one of the players: a row of its own */
    :global(.checkbox-field:is([data-profile-id='all'], [data-profile-id='none'])) {
      grid-column: 1 / -1;
    }
  }

  .player-picker-list.is-block {
    grid-template-columns: minmax(0, 1fr);
  }

  /* Two in a row while both fit: a name never breaks */
  .player-picker-list.is-paired {
    display: flex;
    flex-wrap: wrap;
    gap: 0;

    :global(.checkbox-field) {
      flex: 0 0 50%;
      min-width: max-content;
    }

    :global(.checkbox-field[data-profile-id='all']) {
      flex-basis: 100%;
    }
  }

  /* As high as the heading with a button in the next block */
  .player-picker > :global(.block-title) {
    line-height: 32px;
  }
</style>

<script lang="ts">
  // «Кому»: which players an action of the master goes to. The row «Все игроки» switches everyone at once, below it
  // each player has a box of their own. Holds those who are left out, so that everyone is selected at first,
  // also when the list of players arrives later than the picker opens.
  import CheckboxField from './CheckboxField.svelte'
  import FieldLabel from './FieldLabel.svelte'
  import TabButton from './TabButton.svelte'

  interface Props {
    players: { id: string; name: string }[]
    excluded: string[]
    // data-testid of «Все игроки» and of every player; data-profile-id tells them apart
    itemTestId?: string
  }

  let { players, excluded = $bindable(), itemTestId }: Props = $props()

  const selectedCount = $derived(players.filter(({ id }) => !excluded.includes(id)).length)
  const everyoneSelected = $derived(selectedCount > 0 && selectedCount === players.length)

  function togglePlayer(id: string) {
    excluded = excluded.includes(id) ? excluded.filter((item) => item !== id) : [...excluded, id]
  }
</script>

<div class="player-picker" role="group" aria-label="Кому">
  <FieldLabel as="p"><span>Кому</span></FieldLabel>
  <CheckboxField
    checked={everyoneSelected}
    indeterminate={selectedCount > 0 && !everyoneSelected}
    disabled={!players.length}
    count="{selectedCount} из {players.length}"
    data-testid={itemTestId}
    data-profile-id="all"
    data-selected={everyoneSelected}
    onchange={() => (excluded = everyoneSelected ? players.map(({ id }) => id) : [])}
  >
    Все игроки
  </CheckboxField>
  <div class="player-picker-list">
    {#each players as { id, name } (id)}
      {@const selected = !excluded.includes(id)}
      <TabButton
        checkable
        {selected}
        aria-pressed={selected}
        title={name}
        data-testid={itemTestId}
        data-profile-id={id}
        data-selected={selected}
        onclick={() => togglePlayer(id)}
      >
        {name}
      </TabButton>
    {/each}
  </div>
</div>

<style>
  .player-picker {
    display: flex;
    flex-direction: column;
    gap: 8px;

    > :global(.checkbox-field) {
      min-height: 32px;
    }
  }

  .player-picker-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--line);

    :global(.tab-button) {
      border-radius: 0;
    }
  }
</style>

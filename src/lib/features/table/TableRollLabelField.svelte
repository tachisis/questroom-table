<script lang="ts">
  // «На что бросаешь?»: the stats, the labels of the game (src/game/game.ts) and an own text.
  // Reports the label and keeps its own choice: the parent starts it over with {#key}.
  import { GAME } from '../../../game/game.ts'
  import { ROLL_LABEL_MAX_LENGTH, STAT_KEYS, type RollLabel, type StatKey } from '../../repositories/game-table.ts'
  import SelectField from '../../ui/SelectField.svelte'
  import TextInput from '../../ui/TextInput.svelte'

  interface Props {
    // The first option: no label yet
    emptyLabel: string
    disabled?: boolean
    onchange: (label: RollLabel | null) => void
  }

  let { emptyLabel, disabled = false, onchange }: Props = $props()

  const CUSTOM = 'custom'
  let choice = $state('')
  let customText = $state('')
  const customLabel = $derived(customText.trim())

  function report() {
    if (choice === CUSTOM) onchange(customLabel ? { text: customLabel, stat: null } : null)
    else if (choice.startsWith('stat:')) {
      const stat = choice.slice('stat:'.length) as StatKey
      onchange({ text: GAME.statLabels[stat], stat })
    } else onchange(choice ? { text: choice.slice('text:'.length), stat: null } : null)
  }

  // The field appears after «Своя подпись…»: typing goes on without another click
  function focusOnMount(node: HTMLElement) {
    node.querySelector('input')?.focus()
  }
</script>

<div class="roll-label-field">
  <SelectField
    bind:value={choice}
    {disabled}
    aria-label="На что бросаешь?"
    title="На что бросаешь?"
    data-testid="roll-label-select"
    onchange={report}
  >
    <option value="">{emptyLabel}</option>
    <optgroup label="Показатели">
      {#each STAT_KEYS as stat (stat)}<option value="stat:{stat}">{GAME.statLabels[stat]}</option>{/each}
    </optgroup>
    {#each GAME.rollLabels as { group, labels } (group)}
      <optgroup label={group}>
        {#each labels as label}
          {@const text = typeof label === 'string' ? label : label.text}
          <option value="text:{text}">{typeof label === 'string' ? text : `${text} — ${label.hint}`}</option>
        {/each}
      </optgroup>
    {/each}
    <option value={CUSTOM}>Своя подпись…</option>
  </SelectField>
  {#if choice === CUSTOM}
    <div use:focusOnMount>
      <TextInput
        bind:value={customText}
        {disabled}
        maxlength={ROLL_LABEL_MAX_LENGTH}
        placeholder="до {ROLL_LABEL_MAX_LENGTH} знаков"
        aria-label="Своя подпись к броску"
        data-testid="roll-label-text"
        oninput={report}
      />
    </div>
  {/if}
</div>

<style>
  .roll-label-field {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>

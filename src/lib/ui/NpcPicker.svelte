<!--
@component
Button that drops down the list of NPCs with checkboxes, portraits and occupations; the list stays open while the master ticks. A press outside or Escape closes it. The chosen ones are shown by the parent, usually as pills.

**Use for:** putting NPCs on the table and taking them off.

**Not for:** players (PlayerPicker); one value from a short list (SelectField).
-->

<script lang="ts" module>
  export interface NpcPickerOption {
    id: string
    name: string
    occupation?: string
    portraitUrl?: string | null
    selected: boolean
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  interface Props {
    npcs: NpcPickerOption[]
    /** Text of the button */
    label: string
    disabled?: boolean
    /** A choice is being saved: the ticks wait */
    busy?: boolean
    /** Said in the open list while there are no NPCs */
    emptyText?: string
    /** Stands above the list, such as a setting for the next choice */
    header?: Snippet
    buttonTestId?: string
    optionTestId?: string
    onopen?: () => void
    onchange: (npcId: string, selected: boolean) => void
  }

  let {
    npcs,
    label,
    disabled = false,
    busy = false,
    emptyText,
    header,
    buttonTestId = 'npc-picker-button',
    optionTestId = 'npc-picker-option',
    onopen,
    onchange,
  }: Props = $props()

  const id = $props.id()
  let isOpen = $state(false)
  let root = $state<HTMLElement>()

  function toggle() {
    isOpen = !isOpen
    if (isOpen) onopen?.()
  }

  function closeOutside(event: PointerEvent) {
    if (isOpen && root && !root.contains(event.target as Node)) isOpen = false
  }

  // Caught before the window: Escape closes the list and leaves the panel around it open
  function closeOnEscape(event: KeyboardEvent) {
    if (!isOpen || event.key !== 'Escape') return
    event.stopPropagation()
    isOpen = false
  }
</script>

<svelte:window onpointerdown={closeOutside} onkeydowncapture={closeOnEscape} />

<div class="npc-picker" bind:this={root}>
  <button
    type="button"
    class="npc-picker-button"
    class:is-open={isOpen}
    aria-expanded={isOpen}
    aria-controls="{id}-list"
    data-testid={buttonTestId}
    {disabled}
    onclick={toggle}
  >
    <Icon name="person" />
    <span>{label}</span>
    <i class="npc-picker-chevron"><Icon name="chevron" /></i>
  </button>
  {#if isOpen}
    <div class="npc-picker-list" id="{id}-list" role="group" aria-label="NPC из базы">
      {@render header?.()}
      {#each npcs as npc (npc.id)}
        <button
          type="button"
          role="checkbox"
          class="npc-picker-option"
          class:is-selected={npc.selected}
          aria-checked={npc.selected}
          data-testid={optionTestId}
          data-npc-id={npc.id}
          disabled={busy}
          onclick={() => onchange(npc.id, !npc.selected)}
        >
          <span class="npc-picker-checkbox" aria-hidden="true"><Icon name="check" /></span>
          <span class="npc-picker-portrait" aria-hidden="true">
            {#if npc.portraitUrl}<img src={npc.portraitUrl} alt="" />{:else}{npc.name.slice(0, 1)}{/if}
          </span>
          <span class="npc-picker-name">
            <b>{npc.name}</b>{#if npc.occupation}<i>{npc.occupation}</i>{/if}
          </span>
        </button>
      {:else}
        {#if emptyText}<p class="npc-picker-empty">{emptyText}</p>{/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .npc-picker {
    position: relative;
  }

  .npc-picker-button {
    width: 100%;
    height: 32px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-s);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 400 13px/1 var(--font-text);
    text-align: left;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    span {
      flex: 1;
    }

    .npc-picker-chevron {
      display: flex;
      color: var(--text-muted);
      transition: transform 0.2s;

      :global(.icon) {
        width: 14px;
        height: 14px;
      }
    }
  }

  .npc-picker-button.is-open {
    box-shadow: inset 0 0 0 1px var(--cyan);
    color: var(--text-strong);

    .npc-picker-chevron {
      transform: rotate(180deg);
    }
  }

  .npc-picker-button:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    outline: none;
  }

  .npc-picker-button:disabled {
    color: var(--text-faint);
    cursor: default;
  }

  .npc-picker-list {
    position: absolute;
    z-index: 4;
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    max-height: 280px;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 4px;
    background: var(--surface-disabled);
    box-shadow:
      inset 0 0 0 1px var(--line),
      0 16px 40px var(--shadow-depth);
  }

  .npc-picker-option {
    min-height: 44px;
    flex: none;
    display: grid;
    grid-template-columns: 16px 32px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    text-align: left;
  }

  .npc-picker-option:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 1px;
  }

  .npc-picker-checkbox {
    width: 16px;
    height: 16px;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 0 1px var(--text-muted);
    color: transparent;

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 3;
    }
  }

  .npc-picker-option.is-selected {
    .npc-picker-checkbox {
      background: var(--red);
      box-shadow: none;
      color: var(--bg);
    }
  }

  .npc-picker-portrait {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-muted);
    font: 500 13px/1 var(--font-display);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 20%;
    }
  }

  .npc-picker-name {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b,
    i {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      color: var(--text);
      font: 500 13px/1.2 var(--font-text);
    }

    i {
      color: var(--text-muted);
      font: 500 11px/1.2 var(--font-mono);
      font-style: normal;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
  }

  .npc-picker-empty {
    margin: 0;
    padding: 8px;
    color: var(--text-muted);
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  @media (hover: hover) {
    .npc-picker-button:hover:not(:disabled) {
      box-shadow: inset 0 0 0 1px var(--cyan);
      color: var(--text-strong);
    }

    .npc-picker-option:hover:not(:disabled) {
      background: color-mix(in srgb, var(--cyan) 8%, transparent);
    }
  }
</style>

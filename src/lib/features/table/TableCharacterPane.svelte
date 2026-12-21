<script lang="ts" module>
  export const STAT_LABELS = ['Сон', 'Голод', 'Физика', 'Менталка']
</script>

<script lang="ts">
  // Left pane: the character card, stats and notes. The master switches between players and NPCs.
  import { onDestroy } from 'svelte'
  import { NAMES, TABLE_PLAYER_ORDER, type ProfileId } from '../../auth/profiles.ts'
  import { STAT_KEYS, type StatKey } from '../../repositories/game-table.ts'
  import { gameTable, type StatTarget } from '../../stores/game-table.svelte.ts'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { NoteDraft } from './note-draft.svelte.ts'
  import { characterDisplayName } from '../characters/display-name.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'

  interface Props {
    isMaster: boolean
    profileId: ProfileId
    assets: TableAssetUrls
  }

  let { isMaster, profileId, assets }: Props = $props()

  type Selection = { kind: 'player'; profileId: ProfileId } | { kind: 'npc'; npcId: string }
  let selection = $state<Selection>({ kind: 'player', profileId: TABLE_PLAYER_ORDER[0] })

  // A player always sees their own card
  const shown = $derived<Selection>(isMaster ? selection : { kind: 'player', profileId })
  const npc = $derived(shown.kind === 'npc' ? gameTable.npcs.find((item) => item.id === shown.npcId) : undefined)
  const character = $derived(
    shown.kind === 'player' ? gameTable.characters.find((item) => item.profile_id === shown.profileId) : undefined,
  )
  const playerName = $derived(shown.kind === 'player' ? NAMES[shown.profileId] : '')
  const statTarget = $derived<StatTarget>(
    shown.kind === 'player' ? { kind: 'character', profileId: shown.profileId } : { kind: 'npc', npcId: shown.npcId },
  )
  const cardName = $derived(
    npc ? characterDisplayName(npc) : (character && characterDisplayName(character)) || playerName,
  )
  const occupation = $derived(npc?.occupation ?? character?.occupation ?? '')
  const portrait = $derived(assets.url('portraits', npc?.portrait_path ?? character?.portrait_path))
  const canEditStats = $derived(isMaster)
  // Players write their own notes, the master writes NPC notes; player notes are read-only for the master
  const notesEditable = $derived(shown.kind === 'npc' || !isMaster)
  const notesKey = $derived(shown.kind === 'npc' ? `npc:${shown.npcId}` : `character:${shown.profileId}`)
  const serverNotes = $derived(
    shown.kind === 'npc' ? gameTable.npcNotes(shown.npcId) : gameTable.characterNotes(shown.profileId),
  )

  const notesLoaded = $derived(shown.kind === 'npc' ? gameTable.npcNotesLoaded : gameTable.characterNotesLoaded)

  const notes = new NoteDraft(
    async (key, value) => {
      const [kind, id] = key.split(':')
      if (kind === 'npc') await gameTable.saveNpcNotes(id, value)
      else await gameTable.saveCharacterNotes(id, value)
    },
    (error) => gameTable.reportError(error),
  )

  $effect(() => {
    notes.sync(notesEditable ? notesKey : null, serverNotes)
  })

  // The NPC was deleted in the editor: fall back to the first player
  $effect(() => {
    if (selection.kind === 'npc' && gameTable.npcs.length && !npc) {
      selection = { kind: 'player', profileId: TABLE_PLAYER_ORDER[0] }
    }
  })

  onDestroy(() => void notes.dispose())

  function selectNpc(event: Event) {
    const npcId = (event.currentTarget as HTMLSelectElement).value
    selection = npcId ? { kind: 'npc', npcId } : { kind: 'player', profileId: TABLE_PLAYER_ORDER[0] }
  }

  function statTone(value: number) {
    return value <= 3 ? 'low' : value <= 6 ? 'mid' : 'high'
  }

  // Clicking dot k sets k; clicking the last filled dot lowers the value by one, but not below 1
  function clickDot(stat: StatKey, dot: number, value: number) {
    void gameTable.setStat(statTarget, stat, dot === value ? Math.max(1, dot - 1) : dot)
  }
</script>

<aside class="table-pane character-pane" aria-label="Карточка персонажа" data-testid="character-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <div class="character-pane-inner table-scroll">
    {#if isMaster}
      <div class="character-pane-picker">
        <div class="character-pane-tabs" role="group" aria-label="Персонаж игрока">
          {#each TABLE_PLAYER_ORDER as id (id)}
            {@const selected = shown.kind === 'player' && shown.profileId === id}
            <button
              type="button"
              class="table-tab"
              class:is-selected={selected}
              aria-pressed={selected}
              data-testid="character-tab"
              data-profile-id={id}
              onclick={() => (selection = { kind: 'player', profileId: id })}
            >
              {NAMES[id]}
            </button>
          {/each}
        </div>
        <div class="table-select">
          <label class="table-visually-hidden" for="character-pane-npc">NPC мастера</label>
          <select
            id="character-pane-npc"
            class:is-selected={shown.kind === 'npc'}
            value={shown.kind === 'npc' ? shown.npcId : ''}
            onchange={selectNpc}
            data-testid="character-npc-select"
          >
            <option value="">NPC мастера…</option>
            {#each gameTable.npcs as item (item.id)}
              <option value={item.id}>{characterDisplayName(item)}</option>
            {/each}
          </select>
          <svg
            class="table-select-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"></path>
          </svg>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6"></path>
          </svg>
        </div>
      </div>
    {/if}

    <div
      class="character-card"
      data-testid="character-card"
      data-kind={shown.kind}
      data-profile-id={shown.kind === 'player' ? shown.profileId : undefined}
    >
      {#if portrait}
        <img class="character-card-portrait" src={portrait} alt="Портрет: {cardName}" />
      {:else}
        <span class="character-card-portrait is-empty" aria-hidden="true">{cardName.slice(0, 1)}</span>
      {/if}
      <div class="character-card-info">
        <h2 class="character-card-name">{cardName}</h2>
        <p class="table-label">
          {#if shown.kind === 'npc'}
            <span>NPC · <b>мастер</b></span>
          {:else}
            <span>Игрок · <b>{playerName}</b></span>
          {/if}
        </p>
        {#if occupation}<p class="character-card-occupation">{occupation}</p>{/if}
      </div>
      <span class="character-card-phone" title="Скоро">
        <SecondaryButton disabled aria-label="Телефон персонажа, скоро">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="6.5" y="2.5" width="11" height="19" rx="2.5"></rect><path d="M10.5 18.5h3"></path>
          </svg>
        </SecondaryButton>
      </span>
    </div>

    <div class="character-stats" role="list" aria-label="Показатели">
      {#each STAT_KEYS as stat, index (stat)}
        {@const value = gameTable.statValue(statTarget, stat)}
        {@const tone = statTone(value)}
        <div class="character-stat" role="listitem" data-testid="character-stat" data-stat={stat} data-value={value}>
          <span class="character-stat-name">{STAT_LABELS[index]}</span>
          {#if canEditStats}
            <div class="character-stat-dots is-editable" role="group" aria-label="{STAT_LABELS[index]}: {value} из 10">
              {#each { length: 10 } as _, dotIndex (dotIndex)}
                <button
                  type="button"
                  class="character-stat-dot"
                  data-tone={dotIndex < value ? tone : undefined}
                  data-testid="character-stat-dot"
                  data-dot={dotIndex + 1}
                  aria-label="{STAT_LABELS[index]}: {dotIndex + 1}"
                  title="{dotIndex + 1} из 10"
                  onclick={() => clickDot(stat, dotIndex + 1, value)}
                ></button>
              {/each}
            </div>
            <div class="character-stat-steps">
              <button
                type="button"
                class="character-stat-step"
                aria-label="Уменьшить: {STAT_LABELS[index]}"
                data-testid="character-stat-step"
                data-delta="-1"
                disabled={value <= 1}
                onclick={() => void gameTable.setStat(statTarget, stat, value - 1)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"></path></svg>
              </button>
              <button
                type="button"
                class="character-stat-step"
                aria-label="Увеличить: {STAT_LABELS[index]}"
                data-testid="character-stat-step"
                data-delta="1"
                disabled={value >= 10}
                onclick={() => void gameTable.setStat(statTarget, stat, value + 1)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"></path></svg>
              </button>
            </div>
          {:else}
            <div
              class="character-stat-dots"
              role="img"
              aria-label="{STAT_LABELS[index]}: {value} из 10"
              title="{value} из 10"
            >
              {#each { length: 10 } as _, dotIndex (dotIndex)}
                <i class="character-stat-dot" data-tone={dotIndex < value ? tone : undefined}></i>
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    </div>

    <div class="character-notes">
      <h2 class="table-block-title">
        {#if shown.kind === 'npc'}Заметки мастера{:else}Заметки · <b>{playerName}</b>{/if}
      </h2>
      {#if notesEditable}
        <label class="table-visually-hidden" for="character-notes-field">Заметки</label>
        <textarea
          id="character-notes-field"
          class="table-notes-box"
          data-testid="character-notes"
          data-editable="true"
          readonly={!notesLoaded}
          aria-busy={!notesLoaded}
          placeholder={notesLoaded ? undefined : 'Загружаю заметки…'}
          value={notes.value}
          oninput={(event) => notes.input(event.currentTarget.value)}
          onblur={() => void notes.flush()}></textarea>
      {:else}
        <p class="table-notes-box" data-testid="character-notes" data-editable="false">
          {serverNotes || 'Игрок пока ничего не записал.'}
        </p>
      {/if}
    </div>
  </div>
</aside>

<style>
  .character-pane-inner {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: -4px;
    padding: 4px;
  }

  .character-pane-picker {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .character-pane-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .character-card {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    align-items: start;
    gap: 12px;
  }

  .character-card-portrait {
    width: 64px;
    height: 84px;
    border-radius: var(--radius-s);
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    filter: saturate(0.75) contrast(1.05);
    object-fit: cover;
    object-position: 50% 15%;
  }

  .character-card-portrait.is-empty {
    display: grid;
    place-items: center;
    color: var(--text-muted);
    font: 500 28px/1 var(--font-display);
    filter: none;
  }

  .character-card-info {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .character-card-name {
    margin: 0;
    color: var(--text-strong);
    font: 500 18px/1.15 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .character-card-occupation {
    margin: 0;
    color: var(--text-2);
    font: 400 13px/1.45 var(--font-text);
  }

  .character-card-phone {
    display: inline-flex;

    :global(.secondary-button) {
      width: 32px;
      padding: 0;
    }
  }

  .character-stats {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .character-stat {
    min-height: 32px;
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);
  }

  .character-stat-name {
    color: var(--text-2);
    font: 400 13px/1.2 var(--font-text);
  }

  .character-stat-dots {
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 10px));
    justify-content: space-between;
    gap: 2px;
  }

  .character-stat-dot {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .character-stat-dot[data-tone='low'] {
    background: var(--red);
    box-shadow: 0 0 5px color-mix(in srgb, var(--red) 60%, transparent);
  }

  .character-stat-dot[data-tone='mid'] {
    background: var(--stat-mid);
    box-shadow: 0 0 5px color-mix(in srgb, var(--stat-mid) 50%, transparent);
  }

  .character-stat-dot[data-tone='high'] {
    background: var(--stat-high);
    box-shadow: 0 0 5px color-mix(in srgb, var(--stat-high) 50%, transparent);
  }

  .character-stat-dots.is-editable {
    .character-stat-dot {
      cursor: pointer;
      transition:
        transform 0.15s,
        box-shadow 0.15s;
    }

    /* a taller hit area than the dot */
    .character-stat-dot::after {
      position: absolute;
      inset: -8px -1px;
      content: '';
    }

    .character-stat-dot:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }
  }

  .character-stat-steps {
    display: flex;
    gap: 3px;
  }

  .character-stat-step {
    position: relative;
    width: 20px;
    height: 20px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    svg {
      width: 12px;
      height: 12px;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 2;
    }
  }

  .character-stat-step::after {
    position: absolute;
    inset: -8px -2px;
    content: '';
  }

  .character-stat-step:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .character-stat-step:disabled {
    color: var(--text-muted);
    cursor: default;
    opacity: 0.4;
  }

  .character-notes {
    min-height: 120px;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 8px;
  }

  @media (hover: hover) {
    .character-stat-dots.is-editable {
      .character-stat-dot:hover {
        box-shadow:
          inset 0 0 0 1px var(--cyan),
          0 0 6px color-mix(in srgb, var(--cyan) 60%, transparent);
        transform: scale(1.35);
      }
    }

    .character-stat-step:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 10px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

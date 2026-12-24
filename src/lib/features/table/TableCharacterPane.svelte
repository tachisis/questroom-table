<script lang="ts">
  // Left pane: the character card, stats and notes. The master switches between players and NPCs.
  import { onDestroy, tick, untrack } from 'svelte'
  import { GAME } from '../../../game/game.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { STAT_KEYS, STAT_REASON_MAX_LENGTH, type StatKey } from '../../repositories/game-table.ts'
  import { gameTable, type StatTarget } from '../../stores/game-table.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CountBadge from '../../ui/CountBadge.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatDots from '../../ui/StatDots.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { NoteDraft } from './note-draft.svelte.ts'
  import { formatDelta, summarizeStatChanges } from './stat-changes.ts'
  import { StatReason } from './stat-reason.svelte.ts'
  import { characterDisplayName } from '../characters/display-name.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'
  import TableStatReason from './TableStatReason.svelte'

  interface Props {
    isMaster: boolean
    profileId: ProfileId
    assets: TableAssetUrls
    // The player's small screen: no notes and no phone button, it has its own tabs
    compact?: boolean
  }

  let { isMaster, profileId, assets, compact = false }: Props = $props()

  type Selection = { kind: 'player'; profileId: ProfileId } | { kind: 'npc'; npcId: string }
  // null is the first player: the list may arrive later than the table opens
  let selection = $state<Selection | null>(null)
  const chosen = $derived.by((): Selection => {
    if (selection?.kind === 'npc') return selection
    if (selection && profiles.playerIds.includes(selection.profileId)) return selection
    return { kind: 'player', profileId: profiles.playerIds[0] ?? '' }
  })

  // A player always sees their own card
  const shown = $derived<Selection>(isMaster ? chosen : { kind: 'player', profileId })
  const npc = $derived(shown.kind === 'npc' ? gameTable.npcs.find((item) => item.id === shown.npcId) : undefined)
  const character = $derived(
    shown.kind === 'player' ? gameTable.characters.find((item) => item.profile_id === shown.profileId) : undefined,
  )
  const playerName = $derived(shown.kind === 'player' ? profiles.nameOf(shown.profileId) : '')
  const statTarget = $derived<StatTarget>(
    shown.kind === 'player' ? { kind: 'character', profileId: shown.profileId } : { kind: 'npc', npcId: shown.npcId },
  )
  const cardName = $derived(
    npc ? characterDisplayName(npc) : (character && characterDisplayName(character)) || playerName,
  )
  const occupation = $derived(npc?.occupation ?? character?.occupation ?? '')
  const portrait = $derived(assets.url('portraits', npc?.portrait_path ?? character?.portrait_path))
  const phoneOwner = $derived(shown.kind === 'npc' ? `npc:${shown.npcId}` : `player:${shown.profileId}`)
  // The master only looks into a player's phone: its unread messages are the player's
  const phoneCount = $derived(isMaster && shown.kind === 'player' ? 0 : phone.unreadCount(phoneOwner))
  const newThingsCount = $derived(
    shown.kind === 'player' ? handouts.fresh.filter((handout) => handout.owner === shown.profileId).length : 0,
  )
  const masterPhoneCount = $derived(phone.unreadCount('master'))
  const canEditStats = $derived(isMaster)
  // Players write their own notes, the master writes NPC notes; player notes are read-only for the master
  const notesEditable = $derived(!compact && (shown.kind === 'npc' || !isMaster))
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
    if (selection?.kind === 'npc' && gameTable.npcs.length && !npc) selection = null
  })

  // The master's words about a stat change, for a player's card only
  const reason = new StatReason()
  $effect(() => {
    void notesKey
    untrack(() => reason.clear())
  })

  // The player's own changes; the master's store has none
  const changes = $derived(summarizeStatChanges(gameTable.statChanges))
  // One reason at a time, the latest first: two would cover each other's rows. Closing it uncovers the previous one.
  const openReason = $derived(changes.find((change) => change.reason && !gameTable.isStatReasonClosed(change.reasonId)))

  let statsList = $state<HTMLElement>()

  // The cross that had the focus is gone: the next reason takes it, or the stats
  async function closeReason(changeId: string) {
    gameTable.closeStatReason(changeId)
    await tick()
    const nextClose = statsList?.querySelector<HTMLElement>('.stat-reason button')
    ;(nextClose ?? statsList)?.focus({ preventScroll: true })
  }

  onDestroy(() => {
    reason.clear()
    void notes.dispose()
  })

  function selectNpc(event: Event) {
    const npcId = (event.currentTarget as HTMLSelectElement).value
    selection = npcId ? { kind: 'npc', npcId } : null
  }

  function phoneLabel(name: string, count: number) {
    return count ? `${name}, непрочитанных: ${count}` : name
  }

  function changeStat(stat: StatKey, value: number) {
    void gameTable.setStat(statTarget, stat, value, shown.kind === 'player' ? reason.use() : '')
  }

  // Clicking dot k sets k; clicking the last filled dot lowers the value by one, but not below 1
  function clickDot(stat: StatKey, dot: number, value: number) {
    changeStat(stat, dot === value ? Math.max(1, dot - 1) : dot)
  }
</script>

<aside class="table-pane character-pane" aria-label="Карточка персонажа" data-testid="character-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <div class="character-pane-inner table-scroll">
    {#if isMaster}
      <div class="character-pane-picker">
        <div class="character-pane-tabs" role="group" aria-label="Персонаж игрока">
          {#each profiles.playerIds as id (id)}
            {@const selected = shown.kind === 'player' && shown.profileId === id}
            <TabButton
              {selected}
              aria-pressed={selected}
              data-testid="character-tab"
              data-profile-id={id}
              title={profiles.nameOf(id)}
              onclick={() => (selection = { kind: 'player', profileId: id })}
            >
              {profiles.nameOf(id)}
            </TabButton>
          {/each}
        </div>
        <label class="table-visually-hidden" for="character-pane-npc">NPC мастера</label>
        <div class="character-pane-npc">
          <SelectField
            id="character-pane-npc"
            size="small"
            icon="person"
            highlighted={shown.kind === 'npc'}
            value={shown.kind === 'npc' ? shown.npcId : ''}
            onchange={selectNpc}
            data-testid="character-npc-select"
          >
            <option value="">NPC мастера…</option>
            {#each gameTable.npcs as item (item.id)}
              <option value={item.id}>{characterDisplayName(item)}</option>
            {/each}
          </SelectField>
          <span class="character-pane-phone">
            <IconButton
              icon="message"
              title="Телефон мастера"
              label={phoneLabel('Телефон мастера', masterPhoneCount)}
              data-testid="master-phone-open"
              onclick={(event: MouseEvent) =>
                phone.open({
                  owner: 'master',
                  opener: event.currentTarget as HTMLElement,
                  writeFrom: shown.kind === 'npc' ? shown.npcId : undefined,
                })}
            />
            <CountBadge count={masterPhoneCount} data-testid="master-phone-count" />
          </span>
        </div>
      </div>
    {/if}

    {#if shown.kind === 'player' && !shown.profileId}
      <p class="table-notes-box" data-testid="character-pane-empty">Игроков пока нет.</p>
    {:else}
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
          <FieldLabel as="p">
            {#if shown.kind === 'npc'}
              <span>NPC · <b>мастер</b></span>
            {:else}
              <span>Игрок · <b>{playerName}</b></span>
            {/if}
          </FieldLabel>
          {#if occupation}<p class="character-card-occupation">{occupation}</p>{/if}
        </div>
        {#if !compact}
          <div class="character-card-buttons">
            <span class="character-pane-phone">
              <IconButton
                icon="phone"
                title="Телефон персонажа"
                label={phoneLabel('Телефон персонажа', phoneCount)}
                data-testid="character-phone-open"
                onclick={(event: MouseEvent) =>
                  phone.open({ owner: phoneOwner, name: cardName, opener: event.currentTarget as HTMLElement })}
              />
              <CountBadge count={phoneCount} data-testid="character-phone-count" />
            </span>
            {#if shown.kind === 'player'}
              {@const owner = shown.profileId}
              <span class="character-pane-phone">
                <IconButton
                  icon="backpack"
                  title="Вещи"
                  label={newThingsCount ? `Вещи, новых: ${newThingsCount}` : 'Вещи'}
                  data-testid="character-things-open"
                  onclick={() => handouts.openThings(owner)}
                />
                <CountBadge count={newThingsCount} data-testid="character-things-count" />
              </span>
            {/if}
          </div>
        {/if}
      </div>

      <div
        class="character-stats"
        role="list"
        aria-label="Показатели"
        tabindex="-1"
        data-testid="character-stats"
        bind:this={statsList}
      >
        {#each STAT_KEYS as stat (stat)}
          {@const value = gameTable.statValue(statTarget, stat)}
          {@const highlight = gameTable.statHighlight(stat)}
          {@const change = changes.find((item) => item.stat === stat)}
          <div class="character-stat-place" role="listitem">
            {#if openReason?.stat === stat}
              {#key openReason.reasonId}
                <TableStatReason
                  {stat}
                  text={openReason.reason}
                  onclose={() => void closeReason(openReason.reasonId)}
                />
              {/key}
            {/if}
            <!-- A new change is a new row: its fade starts over -->
            {#key highlight}
              <div
                class="character-stat"
                class:is-raised={highlight && change && change.delta > 0}
                class:is-lowered={highlight && change && change.delta < 0}
                data-testid="character-stat"
                data-stat={stat}
                data-value={value}
                data-change={highlight ? change?.delta : undefined}
                data-delta={change?.delta}
              >
                <span class="character-stat-name">{GAME.statLabels[stat]}</span>
                {#if canEditStats}
                  <StatDots
                    {value}
                    label={GAME.statLabels[stat]}
                    size="small"
                    onselect={(dot) => clickDot(stat, dot, value)}
                  />
                  <div class="character-stat-steps">
                    <button
                      type="button"
                      class="character-stat-step"
                      aria-label="Уменьшить: {GAME.statLabels[stat]}"
                      data-testid="character-stat-step"
                      data-delta="-1"
                      disabled={value <= 1}
                      onclick={() => changeStat(stat, value - 1)}
                    >
                      <Icon name="minus" />
                    </button>
                    <button
                      type="button"
                      class="character-stat-step"
                      aria-label="Увеличить: {GAME.statLabels[stat]}"
                      data-testid="character-stat-step"
                      data-delta="1"
                      disabled={value >= 10}
                      onclick={() => changeStat(stat, value + 1)}
                    >
                      <Icon name="plus" />
                    </button>
                  </div>
                {:else}
                  <StatDots {value} label={GAME.statLabels[stat]} size={compact ? 'medium' : 'small'} />
                  <!-- Empty too: the scales of all rows stay in line -->
                  <b class="character-stat-delta" class:is-negative={change && change.delta < 0} aria-hidden="true">
                    {#if change}{formatDelta(change.delta)}{/if}
                  </b>
                {/if}
              </div>
            {/key}
          </div>
        {/each}
        {#if isMaster && shown.kind === 'player'}
          <div class="character-stat-reason">
            <TextInput
              size="small"
              maxlength={STAT_REASON_MAX_LENGTH}
              aria-label="Причина изменения показателя для игрока"
              placeholder="Впиши причину перед изменением"
              data-testid="character-stat-reason"
              value={reason.value}
              oninput={(event) => reason.input(event.currentTarget.value)}
            />
          </div>
        {:else if !isMaster}
          <!-- For a screen reader: on the screen the change stands in its row, and the reason above it -->
          <div class="table-visually-hidden" aria-live="polite">
            {#each changes as change (change.stat)}
              <p data-testid="character-stat-change" data-stat={change.stat}>
                {GAME.statLabels[change.stat]}
                {formatDelta(change.delta)}
                {change.reason}
              </p>
            {/each}
          </div>
        {/if}
      </div>

      {#if !compact}
        <div class="character-notes">
          <div class="character-notes-heading">
            <BlockTitle>
              {#if shown.kind === 'npc'}Заметки мастера{:else}Заметки · <b>{playerName}</b>{/if}
            </BlockTitle>
            {#if notesEditable}<SavedMark visible={notes.saved.visible} />{/if}
          </div>
          {#if notesEditable}
            <label class="table-visually-hidden" for="character-notes-field">Заметки</label>
            <TextArea
              id="character-notes-field"
              size="fill"
              data-testid="character-notes"
              data-editable="true"
              readonly={!notesLoaded}
              aria-busy={!notesLoaded}
              placeholder={notesLoaded ? undefined : 'Загружаю заметки…'}
              value={notes.value}
              oninput={(event) => notes.input(event.currentTarget.value)}
              onblur={() => void notes.flush()}
            />
          {:else}
            <p class="table-notes-box" data-testid="character-notes" data-editable="false">
              {serverNotes || 'Игрок пока ничего не записал.'}
            </p>
          {/if}
        </div>
      {/if}
    {/if}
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

  .character-pane-npc {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
  }

  .character-card-buttons {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .character-pane-phone {
    position: relative;
    display: inline-flex;

    :global(.count-badge) {
      position: absolute;
      z-index: 1;
      top: -4px;
      right: -4px;
    }
  }

  .character-stats {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .character-stats:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .character-stat-place {
    position: relative;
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

  .character-stat-delta {
    min-width: 24px;
    color: var(--cyan-text);
    font: 600 13px/1 var(--font-mono);
    text-align: right;
  }

  .character-stat-delta.is-negative {
    color: var(--red-text);
  }

  /* One slow fade, no blinking */
  .character-stat.is-raised {
    animation: stat-raised 5s ease-out both;
  }

  .character-stat.is-lowered {
    animation: stat-lowered 5s ease-out both;

    .character-stat-delta {
      color: var(--text-strong);
    }
  }

  .character-stat-reason {
    padding-top: 8px;
  }

  @keyframes stat-raised {
    from {
      background: color-mix(in srgb, var(--cyan) 35%, transparent);
    }
  }

  @keyframes stat-lowered {
    from {
      background: color-mix(in srgb, var(--red) 40%, transparent);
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

    :global(.icon) {
      width: 12px;
      height: 12px;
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

  .character-notes-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  @media (hover: hover) {
    .character-stat-step:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 10px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

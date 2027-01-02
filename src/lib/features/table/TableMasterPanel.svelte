<script lang="ts">
  // The master panel over the right part of the scene. Every action applies at once, without «Сохранить».
  import { onMount } from 'svelte'
  import { GAME } from '../../../game/game.ts'
  import {
    STAT_KEYS,
    STAT_REASON_MAX_LENGTH,
    type ActiveSceneData,
    type StatKey,
  } from '../../repositories/game-table.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import MapTile from '../../ui/MapTile.svelte'
  import NpcPicker from '../../ui/NpcPicker.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import PlayerPicker from '../../ui/PlayerPicker.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import StepButton from '../../ui/StepButton.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { formatClock } from './format.ts'
  import type { MasterPanelState, MasterPanelTab } from './master-panel-state.svelte.ts'
  import { characterDisplayName } from '../characters/display-name.ts'
  import TableHandouts from './TableHandouts.svelte'
  import { activeIn, outsidersOf, outsidersWarning, toPlayerList } from './scene-players.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'
  import { openViewAs } from '../../view-as/view-as.ts'

  interface Props {
    panel: MasterPanelState
    data: ActiveSceneData
    assets: TableAssetUrls
    onclose: () => void
  }

  let { panel, data, assets, onclose }: Props = $props()

  const tab = $derived(panel.tab)
  // Only the notes wait for the connection in the browser, everything else would be lost
  const offline = $derived(auth.connectionError !== null)
  const { notes, reason } = $derived(panel)

  const TABS: { id: MasterPanelTab; label: string }[] = [
    { id: 'scene', label: 'Сцена' },
    { id: 'stats', label: 'Показатели' },
    { id: 'handouts', label: 'Находки' },
    { id: 'notes', label: 'Заметки' },
  ]

  // Scene tab
  const isLimited = $derived(data.scene.player_ids !== null)
  const outsiders = $derived(outsidersOf(data.scene.player_ids, data.locationReaders))
  const seenBy = $derived(isLimited ? 'видят участники' : 'видят все')
  // Nobody is marked: a scene without players does not exist, so the last choice stays on the table until the next one
  let nobodyChosen = $state(false)

  function choosePlayers(ids: string[]) {
    nobodyChosen = !ids.length
    if (ids.length) void gameTable.setPlayers(toPlayerList(ids, data.scene.player_ids))
  }
  const npcsOnTable = $derived(gameTable.npcs.filter((npc) => data.npcIdsOnTable.includes(npc.id)))
  const selectedMap = $derived(data.maps.find((map) => map.id === data.scene.selected_map_id))
  const visiblePhotoCount = $derived(data.photos.filter((photo) => !photo.hidden).length)
  // Stats tab
  const playerIds = $derived(gameTable.players.map((player) => player.id))
  const recipients = $derived(playerIds.filter((id) => !panel.excluded.includes(id)))
  let lastChange = $state('')

  async function adjustSelected(stat: StatKey, label: string, delta: 1 | -1) {
    const ids = [...recipients]
    if (!ids.length) return
    const who = !isLimited && ids.length === playerIds.length ? 'всем' : ids.map((id) => profiles.nameOf(id)).join(', ')
    if (await gameTable.adjustPlayers(ids, stat, delta, reason.use())) {
      lastChange = `✓ ${label} ${delta > 0 ? '+1' : '−1'} · ${who} · ${formatClock(new Date())}`
    }
  }

  // Notes tab
  const sceneNotesLoaded = $derived(gameTable.sceneNotes?.sceneId === data.scene.id)
  // Closing saves what is still being typed, opening tries again what was not saved
  onMount(() => {
    void notes.flush()
    return () => void notes.flush()
  })
</script>

<div class="master-panel" role="dialog" aria-label="Панель мастера" data-testid="master-panel" data-tab={tab}>
  <div class="master-panel-header">
    <BlockTitle>Панель мастера</BlockTitle>
    <IconButton icon="close" label="Закрыть панель мастера" onclick={onclose} />
  </div>
  <div class="master-panel-tabs" role="tablist" aria-label="Разделы панели">
    {#each TABS as item (item.id)}
      <TabButton
        role="tab"
        selected={item.id === tab}
        aria-selected={item.id === tab}
        data-testid="master-panel-tab"
        data-tab={item.id}
        onclick={() => (panel.tab = item.id)}
      >
        {item.label}
      </TabButton>
    {/each}
  </div>

  <div
    class="master-panel-body table-scroll"
    class:is-offline={offline && tab !== 'notes'}
    role="tabpanel"
    inert={offline && tab !== 'notes'}
    data-testid="master-panel-body"
  >
    {#if tab === 'scene'}
      <section class="master-panel-section" data-testid="master-panel-players">
        <PlayerPicker
          players={profiles.players}
          title="Кто играет"
          chosen={nobodyChosen ? [] : activeIn(data.scene.player_ids)}
          onchange={choosePlayers}
          itemTestId="master-panel-player"
        />
        {#if nobodyChosen}
          <StatusMessage tone="error" icon="alert" data-testid="master-panel-players-empty">
            Выбери хотя бы одного игрока. Пока сцену видят те же, кто и раньше.
          </StatusMessage>
        {:else if isLimited}
          <StatusMessage>Остальные видят экран ожидания.</StatusMessage>
        {/if}
        {#if outsiders.length}
          <StatusMessage tone="info" icon="info" data-testid="master-panel-outsiders">
            {outsidersWarning(outsiders)}
          </StatusMessage>
        {/if}
      </section>

      {#if profiles.players.length}
        <section class="master-panel-section">
          <FieldLabel as="p"><span>Глазами игрока</span></FieldLabel>
          <div class="master-panel-view-as" role="group" aria-label="Открыть сайт глазами игрока">
            {#each profiles.players as player (player.id)}
              <SecondaryButton
                title="Открыть в новой вкладке, только просмотр"
                data-testid="master-panel-view-as"
                data-profile-id={player.id}
                onclick={() => openViewAs(player.id)}
              >
                <Icon name="glasses" />{player.name}
              </SecondaryButton>
            {/each}
          </div>
        </section>
      {/if}

      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>
            Карта локации{#if !data.maps.length}{' · '}<b>у локации нет карт</b>{/if}
          </span>
        </FieldLabel>
        {#if data.maps.length}
          <div class="master-panel-maps" role="radiogroup" aria-label="Карта локации">
            {#each data.maps as map, index (map.id)}
              {@const selected = map.id === data.scene.selected_map_id}
              {@const mapUrl = assets.url('location-maps', map.storage_path)}
              <MapTile
                number={String(index + 1).padStart(2, '0')}
                label={map.label || `Карта ${index + 1}`}
                url={mapUrl}
                {selected}
                data-testid="master-panel-map"
                data-map-id={map.id}
                onclick={() => !selected && void gameTable.selectMap(map.id)}
              />
            {/each}
          </div>
        {/if}
        {#if selectedMap}
          {@const { id, label, storage_path: path } = selectedMap}
          {@const url = assets.url('location-maps', path)}
          {@const hidden = !selectedMap.is_open_to_players}
          <div class="master-panel-list">
            <div class="master-panel-row" class:is-hidden={hidden}>
              {#if url}<img src={url} alt="" />{:else}<span class="master-panel-avatar is-square"></span>{/if}
              <span class="master-panel-name">
                <b>{label}</b><i>На столе · {hidden ? 'скрыта от игроков' : seenBy}</i>
              </span>
              <IconButton
                icon={hidden ? 'eye-off' : 'eye'}
                label="Показывать игрокам карту на столе: {label}"
                lit={!hidden}
                aria-pressed={!hidden}
                title={hidden ? 'Показать игрокам' : 'Скрыть от игроков'}
                data-testid="master-panel-map-visibility"
                onclick={() => void gameTable.setMapOpen(id, hidden)}
              />
            </div>
          </div>
        {/if}
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>
            {#if npcsOnTable.length}NPC на столе · <b>{npcsOnTable.length} из {gameTable.npcs.length}</b>{:else}На столе
              нет NPC{/if}
          </span>
        </FieldLabel>
        {#if npcsOnTable.length}
          <PillList aria-label="NPC на столе">
            {#each npcsOnTable as npc (npc.id)}
              <Pill
                tone="selected"
                data-npc-id={npc.id}
                avatar={{
                  url: assets.url('portraits', npc.portrait_path),
                  letter: characterDisplayName(npc).slice(0, 1),
                }}
                remove={{
                  label: `Убрать со стола: ${characterDisplayName(npc)}`,
                  testId: 'master-panel-npc-remove',
                  onclick: () => void gameTable.setNpcOnTable(npc.id, false),
                }}
              >
                {characterDisplayName(npc)}
              </Pill>
            {/each}
          </PillList>
        {/if}
        <NpcPicker
          npcs={gameTable.npcs.map((npc) => ({
            id: npc.id,
            name: characterDisplayName(npc),
            occupation: npc.occupation,
            portraitUrl: assets.url('portraits', npc.portrait_path),
            selected: data.npcIdsOnTable.includes(npc.id),
          }))}
          label="Выбрать NPC…"
          emptyText="NPC пока нет. Заведи их в редакторе сцен."
          buttonTestId="master-panel-npc-menu"
          optionTestId="master-panel-npc-option"
          onchange={(id, onTable) => void gameTable.setNpcOnTable(id, onTable)}
        />
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>Фото · <b>{visiblePhotoCount} из {data.photos.length}</b></span><span>видят игроки</span>
        </FieldLabel>
        <div class="master-panel-list">
          {#each data.photos as photo, index (photo.id)}
            {@const url = assets.url(photo.bucket, photo.storage_path)}
            {@const caption = photo.caption || `Фото ${index + 1}`}
            <div
              class="master-panel-row"
              class:is-hidden={photo.hidden}
              data-photo-id={photo.id}
              data-photo-source={photo.source}
            >
              {#if url}<img src={url} alt="" />{:else}<span class="master-panel-avatar is-square"></span>{/if}
              <span class="master-panel-name">
                <b>{caption}</b><i>
                  {photo.source === 'location' ? 'Локация · ' : ''}{photo.hidden ? 'скрыто от игроков' : seenBy}
                </i>
              </span>
              <IconButton
                icon={photo.hidden ? 'eye-off' : 'eye'}
                label="Показывать игрокам: {caption}"
                lit={!photo.hidden}
                aria-pressed={!photo.hidden}
                title={photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}
                data-testid="master-panel-photo-visibility"
                onclick={() => void gameTable.setPhotoHidden(photo.id, !photo.hidden)}
              />
            </div>
          {:else}
            <p class="master-panel-note">Фото пока нет</p>
          {/each}
        </div>
      </section>
    {:else if tab === 'stats'}
      <section class="master-panel-section">
        <PlayerPicker
          players={gameTable.players}
          title="Кому"
          chosen={recipients}
          onchange={(ids) => (panel.excluded = playerIds.filter((id) => !ids.includes(id)))}
          itemTestId="master-panel-recipient"
        />
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p"><span>Показатели · <b>всем выбранным</b></span></FieldLabel>
        <div class="master-panel-list">
          {#each STAT_KEYS as stat (stat)}
            <div class="master-panel-stat">
              <span>{GAME.statLabels[stat]}</span>
              <StepButton
                size="wide"
                delta={-1}
                disabled={!recipients.length}
                label="{GAME.statLabels[stat]} минус 1 выбранным"
                data-testid="master-panel-stat-step"
                data-stat={stat}
                onclick={() => void adjustSelected(stat, GAME.statLabels[stat], -1)}
              />
              <StepButton
                size="wide"
                delta={1}
                disabled={!recipients.length}
                label="{GAME.statLabels[stat]} плюс 1 выбранным"
                data-testid="master-panel-stat-step"
                data-stat={stat}
                onclick={() => void adjustSelected(stat, GAME.statLabels[stat], 1)}
              />
            </div>
          {/each}
        </div>
        <TextInput
          size="small"
          maxlength={STAT_REASON_MAX_LENGTH}
          aria-label="Причина изменения показателя для игроков"
          placeholder="Впиши причину перед изменением"
          data-testid="master-panel-stat-reason"
          value={reason.value}
          oninput={(event) => reason.input(event.currentTarget.value)}
        />
        <p class="master-panel-done" class:is-empty={!lastChange} aria-live="polite">
          {lastChange || 'Изменения видны игрокам сразу'}
        </p>
      </section>
    {:else if tab === 'handouts'}
      <TableHandouts shownId={data.scene.shown_handout_id} {assets} />
    {:else}
      <section class="master-panel-section is-grow">
        <FieldLabel as="p">
          <span class="master-panel-notes-title" data-testid="master-panel-notes-title" title={data.scene.title}>
            Заметки к сцене · <b>{data.scene.title}</b>
          </span><SavedMark visible={notes.saved.visible} waiting={(offline || notes.delayed) && notes.unsent} />
        </FieldLabel>
        <label class="visually-hidden" for="master-panel-scene-notes">Заметки мастера к сцене</label>
        <TextArea
          id="master-panel-scene-notes"
          size="fill"
          readonly={!sceneNotesLoaded}
          aria-busy={!sceneNotesLoaded}
          placeholder={sceneNotesLoaded
            ? undefined
            : gameTable.sceneNotesLoadFailed
              ? 'Не удалось загрузить заметки'
              : auth.connectionError
                ? 'Заметки загрузятся, когда связь вернётся.'
                : 'Загружаю заметки…'}
          value={notes.value}
          oninput={(event) => notes.input(event.currentTarget.value)}
          onblur={() => void notes.flush()}
          data-testid="master-panel-scene-notes"
        />
      </section>
    {/if}
  </div>
</div>

<style>
  .master-panel {
    position: absolute;
    z-index: 6;
    top: 52px;
    right: 0;
    bottom: 0;
    width: min(384px, 100%);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: var(--surface-panel);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent),
      -24px 0 60px color-mix(in srgb, var(--bg) 80%, transparent);
    backdrop-filter: blur(8px);
  }

  .master-panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .master-panel-tabs {
    display: grid;
    grid-template-columns: repeat(4, auto);
    gap: 6px;

    :global(.tab-button) {
      padding: 0 6px;
      border-radius: 0;
      letter-spacing: 0.06em;
    }
  }

  .master-panel-body {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: 0 -8px;
    padding: 4px 8px;
  }

  .master-panel-body.is-offline {
    opacity: 0.45;
  }

  .master-panel-view-as {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .master-panel-section {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .master-panel-section.is-grow {
    min-height: 0;
    flex: 1;

    > :global(.text-area) {
      min-height: 160px;
    }
  }

  /* a long title always leaves room for «Сохранено»: it must not get shorter when the mark appears */
  .master-panel-notes-title {
    max-width: calc(100% - 104px);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .master-panel-maps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .master-panel-avatar {
    display: block;
    flex: none;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
  }

  .master-panel-note {
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .master-panel-name {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b {
      overflow: hidden;
      color: var(--text);
      font: 500 13px/1.2 var(--font-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    i {
      overflow: hidden;
      color: var(--text-muted);
      font: 500 11px/1.2 var(--font-mono);
      font-style: normal;
      letter-spacing: 0.1em;
      text-overflow: ellipsis;
      text-transform: uppercase;
      white-space: nowrap;
    }
  }

  .master-panel-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .master-panel-row {
    min-height: 48px;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);

    img,
    .master-panel-avatar {
      width: 36px;
      height: 36px;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
      transition:
        opacity 0.2s,
        filter 0.2s;
    }

    img {
      background: var(--surface-disabled);
      object-fit: cover;
      object-position: 50% 20%;
    }
  }

  .master-panel-row.is-hidden {
    img {
      filter: grayscale(1);
      opacity: 0.4;
    }

    .master-panel-name b {
      color: var(--text-muted);
    }
  }

  .master-panel-stat {
    min-height: 44px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 56px 56px;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);

    span {
      color: var(--text-2);
      font: 400 13px/1.2 var(--font-text);
    }
  }

  .master-panel-done {
    margin: 0;
    color: var(--cyan-text);
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .master-panel-done.is-empty {
    color: var(--text-muted);
  }
</style>

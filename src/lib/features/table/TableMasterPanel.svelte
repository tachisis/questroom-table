<script lang="ts" module>
  export type MasterPanelTab = 'scene' | 'characters' | 'notes'
</script>

<script lang="ts">
  // The master panel over the right part of the scene. Every action applies at once, without «Сохранить».
  import { onDestroy } from 'svelte'
  import { NAMES, TABLE_PLAYER_ORDER, type ProfileId } from '../../auth/profiles.ts'
  import { STAT_KEYS, type ActiveSceneData, type StatKey } from '../../repositories/game-table.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import { STAT_LABELS } from './TableCharacterPane.svelte'
  import { formatClock } from './format.ts'
  import { NoteDraft } from './note-draft.svelte.ts'
  import { characterDisplayName } from '../characters/display-name.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'

  interface Props {
    tab: MasterPanelTab
    data: ActiveSceneData
    assets: TableAssetUrls
    ontab: (tab: MasterPanelTab) => void
    onclose: () => void
  }

  let { tab, data, assets, ontab, onclose }: Props = $props()

  const TABS: { id: MasterPanelTab; label: string }[] = [
    { id: 'scene', label: 'Сцена' },
    { id: 'characters', label: 'Персонажи' },
    { id: 'notes', label: 'Заметки' },
  ]

  // Scene tab
  const selectedMapIndex = $derived(data.maps.findIndex((map) => map.id === data.scene.selected_map_id))
  const npcsOnTable = $derived(gameTable.npcs.filter((npc) => data.npcIdsOnTable.includes(npc.id)))
  const visiblePhotoCount = $derived(data.photos.filter((photo) => !photo.hidden).length)
  let npcMenuOpen = $state(false)
  let npcMenu = $state<HTMLElement>()

  function closeNpcMenuOutside(event: PointerEvent) {
    if (npcMenuOpen && npcMenu && !npcMenu.contains(event.target as Node)) npcMenuOpen = false
  }

  // Characters tab
  let recipients = $state<ProfileId[]>([...TABLE_PLAYER_ORDER])
  let lastChange = $state('')
  // 'anon' or an NPC id; back to the anonym after every message, so the next one does not go out in an NPC's name
  let messageFrom = $state('anon')
  let messageTo = $state<ProfileId | 'all'>(TABLE_PLAYER_ORDER[0])
  let lastPlayer: ProfileId = TABLE_PLAYER_ORDER[0]
  let messageText = $state('')
  let messageStatus = $state('')
  let sending = $state(false)
  // Ids of the last attempt: pressing «Отправить» again after a lost answer must not send the same text twice
  let attempt: { key: string; recipients: { id: string; to: string }[] } | null = null
  const sender = $derived(gameTable.npcs.find((npc) => npc.id === messageFrom))
  const senderUnknownTo = $derived(
    sender
      ? TABLE_PLAYER_ORDER.filter(
          (id) => (messageTo === 'all' || messageTo === id) && !phone.isInBook(id, sender.id),
        ).map((id) => NAMES[id])
      : [],
  )
  const unknownHint = $derived.by(() => {
    if (!senderUnknownTo.length) return ''
    if (senderUnknownTo.length === TABLE_PLAYER_ORDER.length) return 'Все увидят: Отправитель неизвестен'
    const names = [senderUnknownTo.slice(0, -1).join(', '), senderUnknownTo.at(-1)].filter(Boolean).join(' и ')
    return `${names} ${senderUnknownTo.length > 1 ? 'увидят' : 'увидит'}: Отправитель неизвестен`
  })

  // The chosen NPC was deleted: the message waits for a new press, now from the anonym
  $effect(() => {
    if (messageFrom !== 'anon' && gameTable.npcs.length && !sender) messageFrom = 'anon'
  })

  const everyoneSelected = $derived(recipients.length === TABLE_PLAYER_ORDER.length)

  function toggleRecipient(id: ProfileId) {
    recipients = recipients.includes(id)
      ? recipients.filter((item) => item !== id)
      : TABLE_PLAYER_ORDER.filter((item) => item === id || recipients.includes(item))
  }

  async function adjustSelected(stat: StatKey, label: string, delta: 1 | -1) {
    const ids = [...recipients]
    if (!ids.length) return
    const who = ids.length === TABLE_PLAYER_ORDER.length ? 'всем' : ids.map((id) => NAMES[id]).join(', ')
    if (await gameTable.adjustPlayers(ids, stat, delta)) {
      lastChange = `✓ ${label} ${delta > 0 ? '+1' : '−1'} · ${who} · ${formatClock(new Date())}`
    }
  }

  async function sendMessage() {
    const text = messageText.trim()
    if (!text || sending) return
    sending = true
    messageStatus = ''
    const to = messageTo
    const from = sender ? `npc:${sender.id}` : 'anon'
    const fromName = sender ? characterDisplayName(sender) : 'Аноним'
    const key = JSON.stringify([from, to, text])
    if (attempt?.key !== key) {
      const ids = to === 'all' ? TABLE_PLAYER_ORDER : [to]
      attempt = { key, recipients: ids.map((id) => ({ id: crypto.randomUUID(), to: `player:${id}` })) }
    }
    try {
      await phone.sendAs(from, attempt.recipients, text)
      attempt = null
      messageText = ''
      messageFrom = 'anon'
      if (to === 'all') messageTo = lastPlayer
      const toName = to === 'all' ? 'все игроки' : NAMES[to]
      messageStatus = `Отправлено · ${fromName} → ${toName} · ${formatClock(new Date())}`
    } catch (error) {
      gameTable.reportError(error)
    } finally {
      sending = false
    }
  }

  function characterName(id: ProfileId) {
    const character = gameTable.characters.find((item) => item.profile_id === id)
    return character ? characterDisplayName(character) || undefined : undefined
  }

  // Notes tab
  const sceneNotesLoaded = $derived(gameTable.sceneNotes?.sceneId === data.scene.id)
  const notes = new NoteDraft(
    (sceneId, value) => gameTable.saveSceneNotes(sceneId, value),
    (error) => gameTable.reportError(error),
  )

  $effect(() => {
    const sceneId = data.scene.id
    const server = gameTable.sceneNotes
    notes.sync(sceneId, server?.sceneId === sceneId ? server.content : '')
  })

  onDestroy(() => void notes.dispose())
</script>

<svelte:window onpointerdown={closeNpcMenuOutside} />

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
        onclick={() => ontab(item.id)}
      >
        {item.label}
      </TabButton>
    {/each}
  </div>

  <div class="master-panel-body table-scroll" role="tabpanel">
    {#if tab === 'scene'}
      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>
            Карта локации ·
            <b>
              {data.maps.length ? `карта ${selectedMapIndex + 1 || '—'} из ${data.maps.length}` : 'у локации нет карт'}
            </b>
          </span>
        </FieldLabel>
        {#if data.maps.length}
          <div class="master-panel-maps" role="radiogroup" aria-label="Карта локации">
            {#each data.maps as map, index (map.id)}
              {@const selected = map.id === data.scene.selected_map_id}
              {@const mapUrl = assets.url('location-maps', map.storage_path)}
              <button
                type="button"
                role="radio"
                class="master-panel-map"
                class:is-selected={selected}
                aria-checked={selected}
                data-testid="master-panel-map"
                data-map-id={map.id}
                onclick={() => !selected && void gameTable.selectMap(map.id)}
              >
                {#if mapUrl}<img src={mapUrl} alt="" />{/if}
                <i>{String(index + 1).padStart(2, '0')}</i><span>{map.label || `Карта ${index + 1}`}</span>
              </button>
            {/each}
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
        <div class="master-panel-multiselect" bind:this={npcMenu}>
          <button
            type="button"
            class="master-panel-multiselect-button"
            class:is-open={npcMenuOpen}
            aria-haspopup="listbox"
            aria-expanded={npcMenuOpen}
            onclick={() => (npcMenuOpen = !npcMenuOpen)}
            data-testid="master-panel-npc-menu"
          >
            <Icon name="person" />
            <span>Выбрать NPC…</span>
            <i class="master-panel-chevron" class:is-up={npcMenuOpen}><Icon name="chevron" /></i>
          </button>
          {#if npcMenuOpen}
            <div class="master-panel-options" role="listbox" aria-multiselectable="true" aria-label="NPC сцены">
              {#each gameTable.npcs as npc (npc.id)}
                {@const onTable = data.npcIdsOnTable.includes(npc.id)}
                {@const portrait = assets.url('portraits', npc.portrait_path)}
                <button
                  type="button"
                  role="option"
                  class="master-panel-option"
                  class:is-selected={onTable}
                  aria-selected={onTable}
                  data-testid="master-panel-npc-option"
                  data-npc-id={npc.id}
                  onclick={() => void gameTable.setNpcOnTable(npc.id, !onTable)}
                >
                  <i class="master-panel-checkbox" aria-hidden="true">
                    <Icon name="check" />
                  </i>
                  {#if portrait}<img src={portrait} alt="" />{:else}<span class="master-panel-avatar"></span>{/if}
                  <span class="master-panel-name"><b>{characterDisplayName(npc)}</b><i>{npc.occupation}</i></span>
                </button>
              {:else}
                <p class="master-panel-note">NPC пока нет. Заведи их в редакторе сцен.</p>
              {/each}
            </div>
          {/if}
        </div>
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>Фото сцены · <b>{visiblePhotoCount} из {data.photos.length}</b></span><span>видят игроки</span>
        </FieldLabel>
        <div class="master-panel-list">
          {#each data.photos as photo, index (photo.id)}
            {@const url = assets.url('scene-photos', photo.storage_path)}
            {@const caption = photo.caption || `Фото ${index + 1}`}
            <div class="master-panel-row" class:is-hidden={photo.hidden} data-photo-id={photo.id}>
              {#if url}<img src={url} alt="" />{:else}<span class="master-panel-avatar is-square"></span>{/if}
              <span class="master-panel-name">
                <b>{caption}</b><i>{photo.hidden ? 'Скрыто от игроков' : 'Видят все'}</i>
              </span>
              <button
                type="button"
                class="master-panel-eye"
                class:is-hidden={photo.hidden}
                aria-pressed={!photo.hidden}
                aria-label="Показывать игрокам: {caption}"
                title={photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}
                data-testid="master-panel-photo-visibility"
                onclick={() => void gameTable.setPhotoHidden(photo.id, !photo.hidden)}
              >
                <Icon name={photo.hidden ? 'eye-off' : 'eye'} />
              </button>
            </div>
          {:else}
            <p class="master-panel-note">В сцене нет фото</p>
          {/each}
        </div>
      </section>
    {:else if tab === 'characters'}
      <section class="master-panel-section">
        <FieldLabel as="p">
          <span>
            Кому ·
            <b>
              {everyoneSelected ? `все ${recipients.length}` : `${recipients.length} из ${TABLE_PLAYER_ORDER.length}`}
            </b>
          </span>
        </FieldLabel>
        <div class="master-panel-chips" role="group" aria-label="Кому применить">
          <TabButton
            selected={everyoneSelected}
            aria-pressed={everyoneSelected}
            data-testid="master-panel-recipient"
            data-profile-id="all"
            data-selected={everyoneSelected}
            onclick={() => (recipients = everyoneSelected ? [] : [...TABLE_PLAYER_ORDER])}
          >
            Все
          </TabButton>
          {#each TABLE_PLAYER_ORDER as id (id)}
            <TabButton
              selected={recipients.includes(id)}
              aria-pressed={recipients.includes(id)}
              data-testid="master-panel-recipient"
              data-profile-id={id}
              data-selected={recipients.includes(id)}
              onclick={() => toggleRecipient(id)}
            >
              {NAMES[id]}
            </TabButton>
          {/each}
        </div>
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p"><span>Показатели · <b>всем выбранным</b></span></FieldLabel>
        <div class="master-panel-list">
          {#each STAT_KEYS as stat, index (stat)}
            <div class="master-panel-stat">
              <span>{STAT_LABELS[index]}</span>
              <button
                type="button"
                class="master-panel-step"
                disabled={!recipients.length}
                aria-label="{STAT_LABELS[index]} минус 1 выбранным"
                data-testid="master-panel-stat-step"
                data-stat={stat}
                data-delta="-1"
                onclick={() => void adjustSelected(stat, STAT_LABELS[index], -1)}
              >
                −1
              </button>
              <button
                type="button"
                class="master-panel-step"
                disabled={!recipients.length}
                aria-label="{STAT_LABELS[index]} плюс 1 выбранным"
                data-testid="master-panel-stat-step"
                data-stat={stat}
                data-delta="1"
                onclick={() => void adjustSelected(stat, STAT_LABELS[index], 1)}
              >
                +1
              </button>
            </div>
          {/each}
        </div>
        <p class="master-panel-done" class:is-empty={!lastChange} aria-live="polite">
          {lastChange || 'Изменения видны игрокам сразу'}
        </p>
      </section>

      <section class="master-panel-section">
        <FieldLabel as="p"><span>Сообщение в телефон</span></FieldLabel>
        <label class="table-visually-hidden" for="master-panel-message-from">От кого сообщение</label>
        <SelectField
          id="master-panel-message-from"
          size="small"
          icon="person"
          disabled={sending}
          bind:value={messageFrom}
          data-testid="master-panel-message-from"
        >
          <option value="anon">От кого: Аноним</option>
          {#each gameTable.npcs as npc (npc.id)}
            <option value={npc.id}>От кого: {characterDisplayName(npc)}</option>
          {/each}
        </SelectField>
        <label class="table-visually-hidden" for="master-panel-message-to">Кому сообщение</label>
        <SelectField
          id="master-panel-message-to"
          size="small"
          icon="phone"
          disabled={sending}
          bind:value={messageTo}
          onchange={() => {
            if (messageTo !== 'all') lastPlayer = messageTo
          }}
          data-testid="master-panel-message-to"
        >
          <option value="all">Кому: все игроки</option>
          {#each TABLE_PLAYER_ORDER as id (id)}
            {@const name = characterName(id)}
            <option value={id}>Кому: {name ? `${NAMES[id]} · ${name}` : NAMES[id]}</option>
          {/each}
        </SelectField>
        <label class="table-visually-hidden" for="master-panel-message-text">Текст сообщения</label>
        <TextArea
          id="master-panel-message-text"
          placeholder="Например: «Не оборачивайся»"
          maxlength={1000}
          readonly={sending}
          bind:value={messageText}
          data-testid="master-panel-message"
        />
        <div class="master-panel-send">
          <p
            class="master-panel-sent"
            class:is-sent={!unknownHint && !!messageStatus}
            aria-live="polite"
            data-testid="master-panel-message-status"
            data-state={unknownHint ? 'unknown-sender' : messageStatus ? 'sent' : 'idle'}
          >
            {unknownHint || messageStatus || 'Придёт на телефон персонажа'}
          </p>
          <SecondaryButton
            disabled={!messageText.trim() || sending}
            onclick={sendMessage}
            data-testid="master-panel-message-send"
          >
            <Icon name="send" />
            Отправить
          </SecondaryButton>
        </div>
      </section>
    {:else}
      <section class="master-panel-section is-grow">
        <FieldLabel as="p"><span>Заметки к сцене · <b>{data.scene.title}</b></span></FieldLabel>
        <label class="table-visually-hidden" for="master-panel-scene-notes">Заметки мастера к сцене</label>
        <TextArea
          id="master-panel-scene-notes"
          size="fill"
          readonly={!sceneNotesLoaded}
          aria-busy={!sceneNotesLoaded}
          placeholder={sceneNotesLoaded
            ? undefined
            : gameTable.sceneNotesLoadFailed
              ? 'Не удалось загрузить заметки'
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
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;

    :global(.tab-button) {
      border-radius: 0;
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

  .master-panel-maps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .master-panel-map {
    position: relative;
    height: 64px;
    display: flex;
    overflow: hidden;
    align-items: flex-end;
    padding: 8px;
    border: 0;
    border-radius: 0;
    background:
      linear-gradient(color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      linear-gradient(90deg, color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      var(--bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-align: left;
    text-transform: uppercase;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.45;
    }

    span {
      position: relative;
    }

    i {
      position: absolute;
      top: 8px;
      right: 8px;
      color: var(--text-muted);
      font-style: normal;
    }
  }

  .master-panel-map:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .master-panel-map.is-selected {
    box-shadow:
      inset 0 0 0 2px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);

    i {
      color: var(--red-text);
    }
  }

  .master-panel-option,
  .master-panel-row {
    img {
      background: var(--surface-disabled);
      object-fit: cover;
      object-position: 50% 20%;
    }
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

  .master-panel-multiselect {
    position: relative;
  }

  .master-panel-multiselect-button {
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

    .master-panel-chevron {
      display: flex;
      color: var(--text-muted);
      transition: transform 0.2s;

      :global(.icon) {
        width: 14px;
        height: 14px;
      }
    }

    .master-panel-chevron.is-up {
      transform: rotate(180deg);
    }
  }

  .master-panel-multiselect-button.is-open {
    box-shadow: inset 0 0 0 1px var(--cyan);
    color: var(--text-strong);
  }

  .master-panel-multiselect-button:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    outline: none;
  }

  .master-panel-options {
    position: absolute;
    z-index: 4;
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    max-height: 240px;
    display: flex;
    overflow-y: auto;
    flex-direction: column;
    padding: 4px;
    background: var(--surface-disabled);
    box-shadow:
      inset 0 0 0 1px var(--line),
      0 16px 40px color-mix(in srgb, var(--bg) 90%, transparent);
  }

  .master-panel-option {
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

    img,
    .master-panel-avatar {
      width: 32px;
      height: 32px;
    }
  }

  .master-panel-option:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }

  .master-panel-checkbox {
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

  .master-panel-option.is-selected {
    .master-panel-checkbox {
      background: var(--red);
      box-shadow: none;
      color: var(--bg);
    }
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

  .master-panel-eye {
    position: relative;
    width: 32px;
    height: 32px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--cyan-text);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 18px;
      height: 18px;
    }
  }

  .master-panel-eye::after {
    position: absolute;
    inset: -6px;
    content: '';
  }

  .master-panel-eye.is-hidden {
    color: var(--text-muted);
  }

  .master-panel-eye:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .master-panel-chips {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;

    :global(.tab-button) {
      border-radius: 0;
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

  .master-panel-step {
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1 var(--font-mono);
    transition:
      box-shadow 0.2s,
      color 0.2s;
  }

  .master-panel-step:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .master-panel-step:disabled {
    color: var(--text-muted);
    cursor: default;
    opacity: 0.4;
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

  .master-panel-send {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .master-panel-sent {
    min-width: 0;
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.4 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .master-panel-sent.is-sent {
    color: var(--cyan-text);
  }

  @media (hover: hover) {
    .master-panel-map:hover:not(.is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }

    .master-panel-multiselect-button:hover {
      box-shadow: inset 0 0 0 1px var(--cyan);
      color: var(--text-strong);
    }

    .master-panel-option:hover {
      background: color-mix(in srgb, var(--cyan) 8%, transparent);
    }

    .master-panel-eye:hover,
    .master-panel-step:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 10px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

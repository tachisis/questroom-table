<script lang="ts">
  import SceneEditorDropTile from './SceneEditorDropTile.svelte'
  import SceneEditorIcon from './SceneEditorIcon.svelte'
  import type { LocationOption, MapItem, NpcOption, PhotoItem } from './types.ts'

  interface Props {
    title: string
    locationId: string
    selectedMapId: string
    mapHidden: boolean
    sceneLineText: string
    masterNotes: string
    locations: LocationOption[]
    locationTitle: string
    maps: MapItem[]
    photos: PhotoItem[]
    npcs: NpcOption[]
    isPersisted: boolean
    isActive: boolean
    titleError: boolean
    imageBusy: boolean
    imageError: string
    npcBusy: boolean
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onLocationChange: () => void
    onSelectMap: (mapId: string) => void
    onOpenLocation: () => void
    onPhotoFiles: (files: File[]) => void
    onUploadRejected: (message: string) => void
    onSavePhotoCaption: (photoId: string, caption: string) => Promise<void>
    onTogglePhoto: (photoId: string, hidden: boolean) => void
    onDeletePhoto: (photoId: string) => void
    onToggleNpc: (npcId: string, selected: boolean) => void
  }
  let {
    title = $bindable(''),
    locationId = $bindable(''),
    selectedMapId,
    mapHidden = $bindable(),
    sceneLineText = $bindable(''),
    masterNotes = $bindable(''),
    locations,
    locationTitle,
    maps,
    photos,
    npcs,
    isPersisted,
    isActive,
    titleError,
    imageBusy,
    imageError,
    npcBusy,
    onFieldInput,
    onFieldBlur,
    onLocationChange,
    onSelectMap,
    onOpenLocation,
    onPhotoFiles,
    onUploadRejected,
    onSavePhotoCaption,
    onTogglePhoto,
    onDeletePhoto,
    onToggleNpc,
  }: Props = $props()

  let npcMenuOpen = $state(false)
  let npcMenu = $state<HTMLElement | null>(null)
  const selectedNpcs = $derived(npcs.filter((npc) => npc.selected))
  const hiddenPhotos = $derived(photos.filter((photo) => photo.hidden).length)

  // Clicks outside the NPC list and Escape close it
  $effect(() => {
    if (!npcMenuOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (npcMenu && !npcMenu.contains(event.target as Node)) npcMenuOpen = false
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') npcMenuOpen = false
    }
    window.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  })
</script>

<div class="scene-editor-head">
  <label class="scene-editor-field">
    <span class="scene-editor-label"><span>Название сцены</span><span>{isPersisted ? '' : 'новая'}</span></span>
    <input
      class="scene-editor-input is-title"
      class:is-error={titleError}
      data-testid="scene-editor-title-input"
      bind:value={title}
      placeholder="Например, «Испытание Вадима»"
      aria-invalid={titleError}
      oninput={onFieldInput}
      onblur={onFieldBlur}
    />
  </label>
  <label class="scene-editor-field">
    <span class="scene-editor-label"><span>Локация</span><span>обязательно</span></span>
    <span class="scene-editor-select">
      <select data-testid="scene-editor-location-select" bind:value={locationId} onchange={onLocationChange}>
        <option value="" disabled>Выбери локацию</option>
        {#each locations as location (location.id)}
          <option value={location.id}>{location.title}</option>
        {/each}
      </select>
      <SceneEditorIcon name="chevron" />
    </span>
  </label>
</div>

{#if isActive}
  <p class="scene-editor-notice is-info" data-testid="scene-editor-live-notice">
    <SceneEditorIcon name="sync" />
    <span>
      Сцена идёт на столе. Карта, фото, NPC, строка сцены и заметки сразу меняются у всех. Удалить сцену и её фото
      нельзя, пока она не завершена.
    </span>
  </p>
{/if}

<div class="scene-editor-columns">
  <div class="scene-editor-column">
    <section class="scene-editor-block" aria-labelledby="scene-editor-map-title">
      <div class="scene-editor-block-heading">
        <h3 class="scene-editor-block-title" id="scene-editor-map-title">Стартовая карта</h3>
        <span class="scene-editor-label"><span>{locationTitle || 'нет локации'} · <b>{maps.length}</b></span></span>
      </div>
      {#if locationId}
        <div class="scene-editor-maps" role="radiogroup" aria-labelledby="scene-editor-map-title">
          <button
            class="scene-editor-map-tile"
            class:is-selected={!selectedMapId}
            data-testid="scene-editor-map-option"
            data-map-id=""
            type="button"
            role="radio"
            aria-checked={!selectedMapId}
            onclick={() => onSelectMap('')}
          >
            <i>—</i><span>Без карты</span>
          </button>
          {#each maps as map (map.id)}
            <button
              class="scene-editor-map-tile"
              class:is-selected={selectedMapId === map.id}
              data-testid="scene-editor-map-option"
              data-map-id={map.id}
              type="button"
              role="radio"
              aria-checked={selectedMapId === map.id}
              onclick={() => onSelectMap(map.id)}
            >
              {#if map.previewUrl}<img src={map.previewUrl} alt="" />{/if}
              <i>{map.number}</i><span>{map.label}</span>
            </button>
          {/each}
          <button
            class="scene-editor-dashed-tile scene-editor-scene-form-add-map"
            data-testid="scene-editor-add-map-button"
            type="button"
            onclick={onOpenLocation}
          >
            <SceneEditorIcon name="plus" />Карта в локацию
          </button>
        </div>
        {#if !maps.length}
          <p class="scene-editor-hint">
            У локации пока нет карт. Сцена запустится с пустым центром стола; карту можно добавить и потом.
          </p>
        {/if}
        <label class="scene-editor-map-visibility">
          <input
            type="checkbox"
            data-testid="scene-editor-map-visibility"
            checked={mapHidden}
            onchange={(event) => {
              mapHidden = event.currentTarget.checked
              onFieldInput()
            }}
          />
          <span>Скрыть карту от игроков</span>
        </label>
      {:else}
        <p class="scene-editor-hint">
          {locations.length ? 'Сначала выбери локацию.' : 'Локаций пока нет. Создай локацию во вкладке «Локации».'}
        </p>
      {/if}
    </section>

    <section class="scene-editor-block" aria-labelledby="scene-editor-npc-title">
      <div class="scene-editor-block-heading">
        <h3 class="scene-editor-block-title" id="scene-editor-npc-title">NPC на столе</h3>
        <span class="scene-editor-label"><span>выбрано · <b>{selectedNpcs.length}</b></span></span>
      </div>
      {#if selectedNpcs.length}
        <ul class="scene-editor-pills" aria-label="NPC сцены">
          {#each selectedNpcs as npc (npc.id)}
            <li
              class="scene-editor-pill scene-editor-scene-form-pill"
              data-testid="scene-editor-npc-pill"
              data-npc-id={npc.id}
            >
              <span class="scene-editor-avatar" aria-hidden="true">
                {#if npc.portraitUrl}<img src={npc.portraitUrl} alt="" />{:else}{npc.name.slice(0, 1)}{/if}
              </span>
              {npc.name}
              <button
                class="scene-editor-scene-form-pill-remove"
                data-testid="scene-editor-npc-remove"
                type="button"
                aria-label="Убрать со стола: {npc.name}"
                title="Убрать со стола"
                disabled={npcBusy}
                onclick={() => onToggleNpc(npc.id, false)}
              >
                <SceneEditorIcon name="close" />
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="scene-editor-hint">
          {isPersisted ? 'Пока никого. Добавь NPC из общей базы.' : 'NPC можно добавить после сохранения сцены.'}
        </p>
      {/if}
      <div class="scene-editor-scene-form-npc-menu" bind:this={npcMenu}>
        <button
          class="scene-editor-scene-form-npc-toggle"
          class:is-open={npcMenuOpen}
          data-testid="scene-editor-npc-menu-button"
          type="button"
          aria-expanded={npcMenuOpen}
          aria-controls="scene-editor-npc-list"
          disabled={!isPersisted || !npcs.length}
          onclick={() => (npcMenuOpen = !npcMenuOpen)}
        >
          <SceneEditorIcon name="person" />
          <span>{npcs.length ? 'Добавить NPC из базы' : 'В базе пока нет NPC'}</span>
          <SceneEditorIcon name="chevron" />
        </button>
        {#if npcMenuOpen}
          <div
            class="scene-editor-scene-form-npc-list"
            id="scene-editor-npc-list"
            role="group"
            aria-label="NPC из базы"
          >
            {#each npcs as npc (npc.id)}
              <button
                class="scene-editor-scene-form-npc-option"
                class:is-selected={npc.selected}
                data-testid="scene-editor-npc-option"
                data-npc-id={npc.id}
                type="button"
                role="checkbox"
                aria-checked={npc.selected}
                disabled={npcBusy}
                onclick={() => onToggleNpc(npc.id, !npc.selected)}
              >
                <span class="scene-editor-scene-form-checkbox" aria-hidden="true">
                  <SceneEditorIcon name="check" />
                </span>
                <span class="scene-editor-scene-form-npc-portrait" aria-hidden="true">
                  {#if npc.portraitUrl}<img src={npc.portraitUrl} alt="" />{:else}{npc.name.slice(0, 1)}{/if}
                </span>
                <span class="scene-editor-scene-form-npc-name">
                  <b>{npc.name}</b>{#if npc.occupation}<i>{npc.occupation}</i>{/if}
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </section>
  </div>

  <section class="scene-editor-block is-fill" aria-labelledby="scene-editor-photo-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-photo-title">Фото сцены</h3>
      <span class="scene-editor-label"><span>{photos.length} · скрыто <b>{hiddenPhotos}</b></span></span>
    </div>
    <div class="scene-editor-photos">
      {#each photos as photo (photo.id)}
        <div
          class="scene-editor-photo"
          class:is-hidden={photo.hidden}
          data-testid="scene-editor-photo"
          data-photo-id={photo.id}
          data-hidden={photo.hidden}
        >
          {#if photo.previewUrl}
            <img src={photo.previewUrl} alt="" />
          {:else}
            <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
          {/if}
          {#if photo.hidden}
            <span class="scene-editor-hidden-badge"><SceneEditorIcon name="eye-off" />Скрыто</span>
          {/if}
          <div class="scene-editor-scene-form-photo-tools">
            <button
              class="scene-editor-tool"
              class:is-cyan={!photo.hidden}
              class:is-plain={photo.hidden}
              data-testid="scene-editor-photo-visibility"
              type="button"
              aria-pressed={!photo.hidden}
              aria-label="{photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}: {photo.caption || 'фото'}"
              title={photo.hidden ? 'Скрыто от игроков. Нажми, чтобы показать' : 'Видят все. Нажми, чтобы скрыть'}
              onclick={() => onTogglePhoto(photo.id, !photo.hidden)}
            >
              <SceneEditorIcon name={photo.hidden ? 'eye-off' : 'eye'} />
            </button>
            <button
              class="scene-editor-tool"
              data-testid="scene-editor-photo-delete"
              type="button"
              aria-label="Удалить фото: {photo.caption || 'без подписи'}"
              title={photo.canDelete ? 'Удалить фото' : photo.deleteReason}
              disabled={!photo.canDelete || imageBusy}
              onclick={() => onDeletePhoto(photo.id)}
            >
              <SceneEditorIcon name="trash" />
            </button>
          </div>
          <label class="scene-editor-visually-hidden" for="scene-editor-caption-{photo.id}">Подпись фото</label>
          <input
            class="scene-editor-scene-form-caption"
            id="scene-editor-caption-{photo.id}"
            data-testid="scene-editor-photo-caption"
            value={photo.caption}
            placeholder="Подпись"
            onkeydown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            onblur={async (event) => {
              const input = event.currentTarget
              await onSavePhotoCaption(photo.id, input.value)
              // A trimmed or failed caption leaves the stored value unchanged, so Svelte would not reset the field
              if (document.activeElement !== input) input.value = photo.caption
            }}
          />
        </div>
      {/each}
      <SceneEditorDropTile
        label="Добавить фото"
        hint={isPersisted ? 'перетащи сюда · до 50 КБ' : 'после сохранения сцены'}
        testId="scene-editor-photo-upload"
        multiple
        disabled={!isPersisted}
        busy={imageBusy}
        onFiles={onPhotoFiles}
        onRejected={onUploadRejected}
      />
    </div>
    {#if imageError}
      <p class="scene-editor-hint is-error" data-testid="scene-editor-upload-error" data-status="error" role="alert">
        {imageError}
      </p>
    {/if}
  </section>
</div>

<div class="scene-editor-columns">
  <section class="scene-editor-block" aria-labelledby="scene-editor-line-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-line-title">Строка сцены</h3>
      <span class="scene-editor-label"><span>внизу стола при запуске</span></span>
    </div>
    <label class="scene-editor-visually-hidden" for="scene-editor-line">Стартовый текст строки сцены</label>
    <textarea
      class="scene-editor-scene-line"
      id="scene-editor-line"
      data-testid="scene-editor-line-input"
      bind:value={sceneLineText}
      rows="2"
      placeholder="Что игроки прочтут внизу стола, когда сцена начнётся"
      oninput={onFieldInput}
      onblur={onFieldBlur}></textarea>
  </section>
  <section class="scene-editor-block" aria-labelledby="scene-editor-notes-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-notes-title">Заметки мастера</h3>
      <span class="scene-editor-label">
        <span class="scene-editor-private"><SceneEditorIcon name="lock" />видишь только ты</span>
      </span>
    </div>
    <label class="scene-editor-visually-hidden" for="scene-editor-notes">Заметки мастера к сцене</label>
    <textarea
      class="scene-editor-notes"
      id="scene-editor-notes"
      data-testid="scene-editor-notes-input"
      bind:value={masterNotes}
      rows="3"
      placeholder="Что должно случиться, кто что знает, чего не говорить"
      oninput={onFieldInput}
      onblur={onFieldBlur}></textarea>
  </section>
</div>

<style>
  .scene-editor-scene-form-add-map {
    height: 72px;
  }

  .scene-editor-scene-form-pill {
    padding-right: 4px;
  }

  .scene-editor-scene-form-pill-remove {
    position: relative;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--red-text);
    cursor: pointer;

    :global(.scene-editor-icon) {
      width: 14px;
      height: 14px;
    }
  }

  .scene-editor-scene-form-pill-remove::after {
    position: absolute;
    inset: -4px;
    content: '';
  }

  .scene-editor-scene-form-pill-remove:focus-visible,
  .scene-editor-scene-form-npc-option:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 1px;
  }

  .scene-editor-scene-form-npc-menu {
    position: relative;
  }

  .scene-editor-scene-form-npc-toggle {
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

    :global(.scene-editor-icon:last-child) {
      width: 14px;
      height: 14px;
      color: var(--text-muted);
      transition: transform 0.2s;
    }
  }

  .scene-editor-scene-form-npc-toggle.is-open {
    box-shadow: inset 0 0 0 1px var(--cyan);
    color: var(--text-strong);

    :global(.scene-editor-icon:last-child) {
      transform: rotate(180deg);
    }
  }

  .scene-editor-scene-form-npc-toggle:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
    outline: none;
  }

  .scene-editor-scene-form-npc-toggle:disabled {
    color: var(--text-faint);
    cursor: default;
  }

  .scene-editor-scene-form-npc-list {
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

  .scene-editor-scene-form-npc-option {
    min-height: 44px;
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

  .scene-editor-scene-form-checkbox {
    width: 16px;
    height: 16px;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 0 1px var(--text-muted);
    color: transparent;

    :global(.scene-editor-icon) {
      width: 12px;
      height: 12px;
      stroke-width: 3;
    }
  }

  .scene-editor-scene-form-npc-option.is-selected {
    .scene-editor-scene-form-checkbox {
      background: var(--red);
      box-shadow: none;
      color: var(--bg);
    }
  }

  .scene-editor-scene-form-npc-portrait {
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

  .scene-editor-scene-form-npc-name {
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

  .scene-editor-scene-form-photo-tools {
    position: absolute;
    z-index: 2;
    top: 6px;
    right: 6px;
    display: flex;
    gap: 4px;
  }

  .scene-editor-scene-form-caption {
    position: absolute;
    z-index: 1;
    right: 0;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 32px;
    padding: 10px 8px 0;
    border: 0;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 90%, transparent) 60%);
    color: var(--text);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    outline: none;
    text-transform: uppercase;
  }

  .scene-editor-scene-form-caption::placeholder {
    color: var(--text-muted);
  }

  .scene-editor-scene-form-caption:focus-visible {
    background: color-mix(in srgb, var(--bg) 95%, transparent);
    box-shadow: inset 0 0 0 1px var(--cyan);
  }

  @media (hover: hover) {
    .scene-editor-scene-form-pill-remove:hover:not(:disabled) {
      background: color-mix(in srgb, var(--red) 20%, transparent);
      color: var(--text-strong);
    }

    .scene-editor-scene-form-npc-toggle:hover:not(:disabled) {
      box-shadow: inset 0 0 0 1px var(--cyan);
      color: var(--text-strong);
    }

    .scene-editor-scene-form-npc-option:hover:not(:disabled) {
      background: color-mix(in srgb, var(--cyan) 8%, transparent);
    }
  }
</style>

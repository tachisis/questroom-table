<script lang="ts">
  import { areNpcStatsValid, isValidNpcStat, type NpcStats } from './validation.ts'
  import ImageUpload from '../../ui/ImageUpload.svelte'

  type EditorTab = 'scenes' | 'locations' | 'npcs' | 'history'
  interface Tab {
    id: EditorTab
    label: string
    createLabel?: string
  }
  interface Option {
    id: string
    title: string
  }
  interface MapItem {
    id: string
    label: string
    storagePath: string
    previewUrl: string | null
    canEdit: boolean
    canDelete: boolean
  }
  interface PhotoItem {
    id: string
    caption: string
    storagePath: string
    previewUrl: string | null
    hidden: boolean
    canDelete: boolean
  }
  type StatKey = keyof NpcStats
  interface Props {
    selectedTab: EditorTab
    activeTab: Tab
    draftOpen: boolean
    title: string
    occupation: string
    sceneLineText: string
    masterNotes: string
    locations: Option[]
    maps: Option[]
    mapItems: MapItem[]
    photoItems: PhotoItem[]
    locationId: string
    selectedMapId: string
    stats: NpcStats
    isPersisted: boolean
    imageFile: File | null
    imageBusy: boolean
    imageError: string
    mapLabel: string
    photoCaption: string
    portraitPreviewUrl: string | null
    portraitExists: boolean
    canEditPortrait: boolean
    readOnly: boolean
    onCreateDraft: () => void
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onLocationChange: () => void
    onDiscreteChange: () => void
    onImageSelect: (file: File) => void
    onDeleteMap: (mapId: string) => void
    onSaveMapLabel: (mapId: string, label: string) => void
    onDeletePhoto: (photoId: string) => void
    onSavePhotoCaption: (photoId: string, caption: string) => void
    onTogglePhoto: (photoId: string, hidden: boolean) => void
    onRemovePortrait: () => void
  }
  let {
    selectedTab,
    activeTab,
    draftOpen,
    title = $bindable(''),
    occupation = $bindable(''),
    sceneLineText = $bindable(''),
    masterNotes = $bindable(''),
    locations,
    maps,
    mapItems,
    photoItems,
    locationId = $bindable(''),
    selectedMapId = $bindable(''),
    stats = $bindable<NpcStats>(),
    isPersisted,
    imageFile = $bindable<File | null>(null),
    imageBusy,
    imageError,
    mapLabel = $bindable(''),
    photoCaption = $bindable(''),
    portraitPreviewUrl,
    portraitExists,
    canEditPortrait,
    readOnly,
    onCreateDraft,
    onFieldInput,
    onFieldBlur,
    onLocationChange,
    onDiscreteChange,
    onImageSelect,
    onDeleteMap,
    onSaveMapLabel,
    onDeletePhoto,
    onSavePhotoCaption,
    onTogglePhoto,
    onRemovePortrait,
  }: Props = $props()

  const npcStatsValid = $derived(areNpcStatsValid(stats))
</script>

<div
  class="scene-editor-workspace"
  id="scene-editor-workspace"
  data-testid="scene-editor-workspace"
  role="tabpanel"
  aria-labelledby="scene-editor-tab-{selectedTab}"
  tabindex="0"
>
  <header class="scene-editor-workspace-heading">
    <div>
      <p class="scene-editor-eyebrow">{activeTab.label.toUpperCase()} / {draftOpen ? 'ЧЕРНОВИК' : 'ОБЗОР'}</p>
      <h2 class="scene-editor-workspace-title" data-testid="scene-editor-workspace-title">
        {#if draftOpen}
          {selectedTab === 'scenes'
            ? 'Подготовка сцены'
            : selectedTab === 'locations'
              ? 'Локация'
              : selectedTab === 'npcs'
                ? 'Карточка NPC'
                : 'Снимок сцены'}
        {:else if selectedTab === 'history'}
          История сцен
        {:else}
          Выбери запись
        {/if}
      </h2>
    </div>
    <span class="scene-editor-workspace-code">QRT / 01</span>
  </header>

  {#if draftOpen}
    <div class="scene-editor-form-scroll">
      {#if selectedTab === 'scenes'}
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">01</span>
            <h3>Основные параметры</h3>
          </div>
          <label class="scene-editor-field">
            <span>Название сцены <i>*</i></span>
            <input
              data-testid="scene-editor-title-input"
              bind:value={title}
              placeholder="Например, «Последний аттракцион»"
              disabled={readOnly}
              oninput={onFieldInput}
              onblur={onFieldBlur}
            />
          </label>
          <label class="scene-editor-field">
            <span>Локация <i>*</i></span>
            <select
              data-testid="scene-editor-location-select"
              bind:value={locationId}
              disabled={readOnly}
              onchange={onLocationChange}
            >
              <option value="">Выбери локацию</option>
              {#each locations as location (location.id)}
                <option value={location.id}>{location.title}</option>
              {/each}
            </select>
          </label>
        </section>

        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">02</span>
            <h3>Стартовая карта</h3>
          </div>
          <div class="scene-editor-empty-module">
            <span class="scene-editor-module-icon" aria-hidden="true">▧</span>
            <div>
              <strong>Карты локации</strong>
              <span>{locationId ? 'Выбери стартовую карту' : 'Сначала выбери локацию'}</span>
            </div>
            {#if locationId}
              <select
                class="scene-editor-map-select"
                data-testid="scene-editor-map-select"
                bind:value={selectedMapId}
                disabled={readOnly}
                aria-label="Стартовая карта"
                onchange={onDiscreteChange}
              >
                <option value="">Без стартовой карты</option>
                {#each maps.filter((map) => map.id) as map (map.id)}
                  <option value={map.id}>{map.title}</option>
                {/each}
              </select>
            {:else}
              <span class="scene-editor-empty-count">—</span>
            {/if}
          </div>
        </section>

        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">03</span>
            <h3>Фото и NPC</h3>
          </div>
          <div class="scene-editor-media-editor">
            <label class="scene-editor-field">
              <span>Подпись фото</span>
              <input
                data-testid="scene-editor-photo-caption-input"
                bind:value={photoCaption}
                placeholder="Например, «Пустой зал»"
                disabled={!isPersisted || readOnly || imageBusy}
              />
            </label>
            <ImageUpload
              label="Добавить фото сцены"
              helperText={isPersisted ? 'JPG, PNG или WebP · до 50 КБ' : 'Сначала сохрани сцену'}
              testId="scene-editor-photo-upload"
              aspectRatio="16 / 9"
              bind:file={imageFile}
              disabled={!isPersisted || readOnly || imageBusy}
              isLoading={imageBusy}
              errorMessage={imageError}
              onFileSelect={onImageSelect}
            />
          </div>
          {#if photoItems.length}
            <div class="scene-editor-photo-list">
              {#each photoItems as photo (photo.id)}
                <article
                  class="scene-editor-photo-item"
                  class:is-hidden={photo.hidden}
                  data-testid="scene-editor-photo"
                  data-photo-id={photo.id}
                  data-hidden={photo.hidden}
                >
                  {#if photo.previewUrl}
                    <img src={photo.previewUrl} alt={photo.caption || 'Фотография сцены'} />
                  {:else}
                    <span class="scene-editor-photo-missing">///</span>
                  {/if}
                  <label class="scene-editor-field">
                    <span>{photo.hidden ? 'Подпись · скрыто от игроков' : 'Подпись'}</span>
                    <input
                      data-testid="scene-editor-photo-caption"
                      value={photo.caption}
                      disabled={readOnly || imageBusy}
                      onblur={(event) => onSavePhotoCaption(photo.id, event.currentTarget.value)}
                    />
                  </label>
                  <div class="scene-editor-media-actions">
                    <button
                      class="scene-editor-media-action"
                      data-testid="scene-editor-photo-visibility"
                      type="button"
                      disabled={readOnly || imageBusy}
                      aria-pressed={!photo.hidden}
                      onclick={() => onTogglePhoto(photo.id, !photo.hidden)}
                    >
                      {photo.hidden ? 'Показать игрокам' : 'Скрыть от игроков'}
                    </button>
                    <button
                      class="scene-editor-media-action is-danger"
                      data-testid="scene-editor-photo-delete"
                      type="button"
                      disabled={!photo.canDelete || imageBusy}
                      title={photo.canDelete ? '' : 'Удалять фото можно только в готовой сцене'}
                      onclick={() => onDeletePhoto(photo.id)}
                    >
                      Удалить
                    </button>
                  </div>
                </article>
              {/each}
            </div>
          {/if}
          <div class="scene-editor-form-pair">
            <button class="scene-editor-empty-module" type="button" disabled>
              <span class="scene-editor-module-icon" aria-hidden="true">◇</span>
              <div><strong>NPC на столе</strong><span>0 выбрано</span></div>
              <span class="scene-editor-empty-count">+</span>
            </button>
          </div>
        </section>

        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">04</span>
            <h3>Текст и заметки</h3>
          </div>
          <label class="scene-editor-field">
            <span>Строка сцены</span>
            <input
              data-testid="scene-editor-line-input"
              bind:value={sceneLineText}
              placeholder="Текст на столе после запуска"
              disabled={readOnly}
              oninput={onFieldInput}
              onblur={onFieldBlur}
            />
          </label>
          <label class="scene-editor-field">
            <span>Заметки мастера</span>
            <textarea
              data-testid="scene-editor-notes-input"
              bind:value={masterNotes}
              rows="4"
              placeholder="Видно только тебе"
              disabled={readOnly}
              oninput={onFieldInput}
              onblur={onFieldBlur}></textarea>
          </label>
        </section>
      {:else if selectedTab === 'locations'}
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">01</span>
            <h3>Локация</h3>
          </div>
          <label class="scene-editor-field">
            <span>Название локации <i>*</i></span>
            <input
              data-testid="scene-editor-title-input"
              bind:value={title}
              placeholder="Например, «Старый парк»"
              disabled={readOnly}
              oninput={onFieldInput}
              onblur={onFieldBlur}
            />
          </label>
        </section>
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">02</span>
            <h3>Карты локации</h3>
          </div>
          {#if mapItems.length}
            <div class="scene-editor-map-list">
              {#each mapItems as map (map.id)}
                <article class="scene-editor-map-item" data-testid="scene-editor-map" data-map-id={map.id}>
                  {#if map.previewUrl}
                    <img src={map.previewUrl} alt={map.label} />
                  {:else}
                    <span class="scene-editor-photo-missing">///</span>
                  {/if}
                  <label class="scene-editor-field">
                    <span>Подпись карты</span>
                    <input
                      data-testid="scene-editor-map-label"
                      value={map.label}
                      disabled={!map.canEdit || imageBusy}
                      onblur={(event) => onSaveMapLabel(map.id, event.currentTarget.value)}
                    />
                  </label>
                  <button
                    class="scene-editor-media-action is-danger"
                    data-testid="scene-editor-map-delete"
                    type="button"
                    disabled={!map.canDelete || imageBusy}
                    title={map.canDelete ? '' : 'Карта используется сценой и защищена от удаления'}
                    onclick={() => onDeleteMap(map.id)}
                  >
                    Удалить карту
                  </button>
                </article>
              {/each}
            </div>
          {/if}
          <label class="scene-editor-field">
            <span>Подпись новой карты</span>
            <input
              data-testid="scene-editor-map-new-label"
              bind:value={mapLabel}
              placeholder="Например, «Вход»"
              disabled={!isPersisted || readOnly || imageBusy}
            />
          </label>
          <ImageUpload
            label="Добавить карту"
            helperText={!isPersisted
              ? 'Сначала сохрани локацию'
              : mapLabel.trim()
                ? 'JPG, PNG или WebP · до 70 КБ · до 1700 px'
                : 'Укажи подпись, затем выбери файл'}
            testId="scene-editor-map-upload"
            aspectRatio="16 / 9"
            bind:file={imageFile}
            disabled={!isPersisted || readOnly || imageBusy || !mapLabel.trim()}
            isLoading={imageBusy}
            errorMessage={imageError}
            onFileSelect={onImageSelect}
          />
        </section>
      {:else if selectedTab === 'npcs'}
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">01</span>
            <h3>Карточка NPC</h3>
          </div>
          <ImageUpload
            label="Портрет NPC"
            helperText={isPersisted
              ? 'JPG, PNG или WebP · до 50 КБ · пропорция 64 × 84'
              : 'Сначала сохрани карточку NPC'}
            testId="scene-editor-npc-portrait-upload"
            imageSrc={portraitPreviewUrl}
            hasImage={portraitExists}
            imageAlt={title ? `Портрет: ${title}` : 'Портрет NPC'}
            aspectRatio="64 / 84"
            width="116px"
            bind:file={imageFile}
            disabled={!isPersisted || readOnly || !canEditPortrait || imageBusy}
            isLoading={imageBusy}
            errorMessage={imageError}
            onFileSelect={onImageSelect}
            onRemove={onRemovePortrait}
          />
          <div class="scene-editor-form-pair">
            <label class="scene-editor-field">
              <span>Имя <i>*</i></span>
              <input
                data-testid="scene-editor-title-input"
                bind:value={title}
                placeholder="Имя NPC"
                disabled={readOnly}
                oninput={onFieldInput}
                onblur={onFieldBlur}
              />
            </label>
            <label class="scene-editor-field">
              <span>Род занятий</span>
              <input
                data-testid="scene-editor-occupation-input"
                bind:value={occupation}
                placeholder="Например, смотритель"
                disabled={readOnly}
                oninput={onFieldInput}
                onblur={onFieldBlur}
              />
            </label>
          </div>
          <div class="scene-editor-field">
            <span>Показатели · 1–10</span>
            <div class="scene-editor-stats">
              {#each [{ label: 'Сон', key: 'sleep' as StatKey }, { label: 'Голод', key: 'hunger' as StatKey }, { label: 'Физика', key: 'physical' as StatKey }, { label: 'Менталка', key: 'mental' as StatKey }] as stat}
                <label>
                  <span>{stat.label}</span><input
                    data-testid="scene-editor-stat-{stat.key}"
                    type="number"
                    min="1"
                    max="10"
                    step="1"
                    inputmode="numeric"
                    aria-invalid={!isValidNpcStat(stats[stat.key])}
                    bind:value={stats[stat.key]}
                    disabled={readOnly}
                    oninput={onFieldInput}
                    onblur={onFieldBlur}
                  />
                </label>
              {/each}
            </div>
            {#if !npcStatsValid}
              <p class="scene-editor-field-error" data-testid="scene-editor-stats-error" role="status">
                Показатели должны быть целыми числами от 1 до 10.
              </p>
            {/if}
          </div>
          <label class="scene-editor-field">
            <span>Заметки мастера</span>
            <textarea
              data-testid="scene-editor-notes-input"
              bind:value={masterNotes}
              rows="4"
              placeholder="Приватные заметки об NPC"
              disabled={readOnly}
              oninput={onFieldInput}
              onblur={onFieldBlur}></textarea>
          </label>
        </section>
      {:else}
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">01</span>
            <h3>Снимок завершённой сцены</h3>
          </div>
          <label class="scene-editor-field">
            <span>Название сцены</span>
            <input data-testid="scene-editor-title-input" bind:value={title} disabled />
          </label>
          <label class="scene-editor-field">
            <span>Локация</span>
            <select data-testid="scene-editor-location-select" bind:value={locationId} disabled>
              {#each locations as location (location.id)}
                <option value={location.id}>{location.title}</option>
              {/each}
            </select>
          </label>
          <label class="scene-editor-field">
            <span>Строка сцены</span>
            <input data-testid="scene-editor-line-input" bind:value={sceneLineText} disabled />
          </label>
          <label class="scene-editor-field">
            <span>Заметки мастера</span>
            <textarea data-testid="scene-editor-notes-input" bind:value={masterNotes} rows="4" disabled></textarea>
          </label>
        </section>
      {/if}
    </div>
  {:else}
    <div class="scene-editor-workspace-empty" data-testid="scene-editor-workspace-empty">
      <span class="scene-editor-empty-mark" aria-hidden="true">///</span>
      <h3>{selectedTab === 'history' ? 'Завершённые сцены' : `Раздел «${activeTab.label}»`}</h3>
      <p>
        {#if selectedTab === 'history'}Снимки сцен будут доступны здесь.{:else}Выбери запись слева или начни новую.{/if}
      </p>
      {#if activeTab.createLabel}
        <button
          class="scene-editor-create-button"
          data-testid="scene-editor-empty-create-button"
          type="button"
          onclick={onCreateDraft}
        >
          <span aria-hidden="true">+</span>
          {activeTab.createLabel}
        </button>
      {/if}
    </div>
  {/if}
</div>

<script lang="ts">
  import { areNpcStatsValid, isValidNpcStat, type NpcStats } from './validation.ts'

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
    locationId: string
    selectedMapId: string
    stats: NpcStats
    readOnly: boolean
    onCreateDraft: () => void
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onLocationChange: () => void
    onDiscreteChange: () => void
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
    locationId = $bindable(''),
    selectedMapId = $bindable(''),
    stats = $bindable<NpcStats>(),
    readOnly,
    onCreateDraft,
    onFieldInput,
    onFieldBlur,
    onLocationChange,
    onDiscreteChange,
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
          <div class="scene-editor-form-pair">
            <button class="scene-editor-empty-module" type="button" disabled>
              <span class="scene-editor-module-icon" aria-hidden="true">▧</span>
              <div><strong>Фотографии сцены</strong><span>0 добавлено</span></div>
              <span class="scene-editor-empty-count">+</span>
            </button>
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
          <button class="scene-editor-map-placeholder" type="button" disabled>
            <span aria-hidden="true">＋</span>
            <strong>Добавить карту</strong>
            <small>JPG, PNG или WebP · до 70 КБ</small>
          </button>
        </section>
      {:else if selectedTab === 'npcs'}
        <section class="scene-editor-form-section">
          <div class="scene-editor-section-heading">
            <span class="scene-editor-section-index">01</span>
            <h3>Карточка NPC</h3>
          </div>
          <button class="scene-editor-map-placeholder scene-editor-portrait-placeholder" type="button" disabled>
            <span aria-hidden="true">◇</span>
            <strong>Портрет</strong>
            <small>Изображение до 50 КБ</small>
          </button>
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

<script lang="ts">
  type EditorTab = 'scenes' | 'locations' | 'npcs' | 'history'
  interface Tab {
    id: EditorTab
    label: string
    createLabel?: string
  }
  interface Entry {
    id: string
    title: string
    status?: string
  }
  interface Props {
    tabs: Tab[]
    selectedTab: EditorTab
    activeTab: Tab
    draftOpen: boolean
    searchQuery?: string
    title: string
    entries: Entry[]
    selectedId: string | null
    onSelectTab: (tab: EditorTab) => void
    onSelectEntry: (id: string) => void
    onCreateDraft: () => void
  }
  let {
    tabs,
    selectedTab = $bindable<EditorTab>(),
    activeTab,
    draftOpen,
    searchQuery = $bindable(''),
    title = $bindable(''),
    entries,
    selectedId,
    onSelectTab,
    onSelectEntry,
    onCreateDraft,
  }: Props = $props()
</script>

<aside class="scene-editor-navigator" data-testid="scene-editor-navigator" aria-label="Навигатор редактора сцен">
  <header class="scene-editor-navigator-heading">
    <div>
      <p class="scene-editor-eyebrow">МАСТЕРСКАЯ</p>
      <h1 class="scene-editor-title">Редактор сцен</h1>
    </div>
    <span class="scene-editor-access-mark" aria-label="Раздел мастера">M</span>
  </header>

  <div class="scene-editor-tabs" role="tablist" aria-label="Разделы редактора">
    {#each tabs as tab (tab.id)}
      <button
        class="scene-editor-tab"
        class:is-selected={selectedTab === tab.id}
        data-testid="scene-editor-tab-{tab.id}"
        type="button"
        role="tab"
        id="scene-editor-tab-{tab.id}"
        aria-selected={selectedTab === tab.id}
        aria-controls="scene-editor-workspace"
        onclick={() => onSelectTab(tab.id)}
      >
        {tab.label}
      </button>
    {/each}
  </div>

  <div class="scene-editor-list-tools">
    <label class="scene-editor-search">
      <span class="scene-editor-visually-hidden">Поиск по названию</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.8" cy="10.8" r="6.3"></circle>
        <path d="m15.4 15.4 4.3 4.3"></path>
      </svg>
      <input
        data-testid="scene-editor-search-input"
        bind:value={searchQuery}
        type="search"
        placeholder="Поиск по названию"
      />
    </label>
    {#if activeTab.createLabel}
      <button
        class="scene-editor-create-button"
        data-testid="scene-editor-create-button"
        type="button"
        onclick={onCreateDraft}
      >
        <span aria-hidden="true">+</span>
        {activeTab.createLabel}
      </button>
    {/if}
  </div>

  <div class="scene-editor-list" data-testid="scene-editor-list" aria-live="polite">
    {#if draftOpen}
      <button
        class="scene-editor-list-item is-selected"
        data-testid="scene-editor-draft-item"
        type="button"
        aria-current="true"
        disabled
      >
        <span class="scene-editor-list-item-mark" aria-hidden="true"></span>
        <span>{title || `Новая сущность · ${activeTab.label.toLowerCase()}`}</span>
        <span class="scene-editor-draft-badge">ЧЕРНОВИК</span>
      </button>
    {:else if entries.length}
      {#each entries as entry (entry.id)}
        <button
          class="scene-editor-list-item"
          class:is-selected={selectedId === entry.id}
          data-testid="scene-editor-list-item"
          data-entry-id={entry.id}
          data-status={entry.status}
          type="button"
          aria-current={selectedId === entry.id ? 'true' : undefined}
          onclick={() => onSelectEntry(entry.id)}
        >
          <span class="scene-editor-list-item-mark" aria-hidden="true"></span>
          <span>{entry.title}</span>
          {#if entry.status}<span class="scene-editor-draft-badge">{entry.status.toUpperCase()}</span>{/if}
        </button>
      {/each}
    {:else}
      <div class="scene-editor-list-empty" data-testid="scene-editor-list-empty">
        <span class="scene-editor-empty-mark" aria-hidden="true">///</span>
        <p>Записей пока нет</p>
      </div>
    {/if}
  </div>

  <div class="scene-editor-navigator-footer">
    <span class="scene-editor-status-dot" aria-hidden="true"></span>
    <span>АРХИВ СЦЕН</span>
    <span class="scene-editor-footer-value">SUPABASE</span>
  </div>
</aside>

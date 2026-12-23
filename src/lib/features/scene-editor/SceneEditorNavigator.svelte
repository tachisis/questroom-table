<script lang="ts">
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import SearchField from '../../ui/SearchField.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import type { EditorTab, EditorTabItem, LocationOption, NavigatorEntry } from './types.ts'

  interface Props {
    tabs: EditorTabItem[]
    selectedTab: EditorTab
    activeTab: EditorTabItem
    isNewDraft: boolean
    draftTitle: string
    // Until the first read succeeds the list must not say that it is empty
    loadState: 'loading' | 'error' | 'ready'
    searchQuery: string
    locationFilter: string
    locations: LocationOption[]
    entries: NavigatorEntry[]
    totalCount: number
    selectedId: string | null
    onSelectTab: (tab: EditorTab) => void
    onSelectEntry: (id: string) => void
    onCreateDraft: () => void
  }
  let {
    tabs,
    selectedTab,
    activeTab,
    isNewDraft,
    draftTitle,
    loadState,
    searchQuery = $bindable(''),
    locationFilter = $bindable(''),
    locations,
    entries,
    totalCount,
    selectedId,
    onSelectTab,
    onSelectEntry,
    onCreateDraft,
  }: Props = $props()

  const LIST_LABELS: Record<EditorTab, { label: string; sort: string; search: string; empty: string }> = {
    scenes: {
      label: 'Сцены',
      sort: 'недавние сверху',
      search: 'Найти сцену',
      empty: 'Сцен пока нет. Создай первую.',
    },
    locations: {
      label: 'Локации',
      sort: 'по алфавиту',
      search: 'Найти локацию',
      empty: 'Локаций пока нет. Создай первую.',
    },
    npcs: { label: 'NPC', sort: 'по алфавиту', search: 'Найти NPC', empty: 'NPC пока нет. Создай первого.' },
    history: {
      label: 'Завершённые',
      sort: 'новые сверху',
      search: 'Найти в истории',
      empty: 'Завершённых сцен пока нет. Они появятся здесь, когда ты завершишь сцену на столе.',
    },
  }
  const PLACEHOLDER_ROWS = 5
  const listText = $derived(LIST_LABELS[selectedTab])
  const showFilter = $derived(selectedTab === 'scenes' || selectedTab === 'history')
  const isFiltered = $derived(!!searchQuery.trim() || (showFilter && !!locationFilter))
</script>

<aside
  class="scene-editor-pane scene-editor-navigator"
  data-testid="scene-editor-navigator"
  aria-label="Навигатор редактора"
>
  <span class="iridescent-border" aria-hidden="true"></span>

  <div class="scene-editor-navigator-tabs" role="tablist" aria-label="Разделы редактора">
    {#each tabs as tab (tab.id)}
      <TabButton
        selected={selectedTab === tab.id}
        count={tab.count}
        data-testid="scene-editor-tab-{tab.id}"
        role="tab"
        id="scene-editor-tab-{tab.id}"
        aria-selected={selectedTab === tab.id}
        aria-controls="scene-editor-workspace"
        onclick={() => onSelectTab(tab.id)}
      >
        {tab.label}
      </TabButton>
    {/each}
  </div>

  <div class="scene-editor-navigator-find">
    <SearchField
      size="small"
      label="Поиск по названию"
      placeholder={listText.search}
      data-testid="scene-editor-search-input"
      bind:value={searchQuery}
    />
    {#if showFilter}
      <SelectField
        size="small"
        aria-label="Фильтр по локации"
        data-testid="scene-editor-location-filter"
        bind:value={locationFilter}
      >
        <option value="">Все локации</option>
        {#each locations as location (location.id)}
          <option value={location.id}>{location.title}</option>
        {/each}
      </SelectField>
    {/if}
  </div>

  {#if activeTab.createLabel}
    <SecondaryButton
      wide
      disabled={loadState !== 'ready'}
      data-testid="scene-editor-create-button"
      onclick={onCreateDraft}
    >
      <Icon name="plus" />{activeTab.createLabel}
    </SecondaryButton>
  {/if}

  <FieldLabel as="p">
    <span>
      {listText.label}{#if loadState === 'ready'}{' · '}<b>{totalCount}</b>{/if}
    </span><span>{listText.sort}</span>
  </FieldLabel>

  <div
    class="scene-editor-navigator-list scene-editor-scroll"
    data-testid="scene-editor-list"
    data-state={loadState}
    aria-live="polite"
    aria-busy={loadState === 'loading'}
  >
    {#if isNewDraft}
      <button
        class="scene-editor-navigator-item is-selected"
        data-testid="scene-editor-draft-item"
        type="button"
        aria-current="true"
        disabled
      >
        <span class="scene-editor-navigator-item-main">
          <b>{draftTitle.trim() || activeTab.createLabel}</b><span>Ещё не сохранено</span>
        </span>
        <span class="scene-editor-navigator-item-side"><span class="scene-editor-navigator-when">черновик</span></span>
      </button>
    {/if}
    {#each entries as entry (entry.id)}
      <button
        class="scene-editor-navigator-item"
        class:is-selected={selectedId === entry.id}
        data-testid="scene-editor-list-item"
        data-entry-id={entry.id}
        data-status={entry.status}
        type="button"
        aria-current={selectedId === entry.id ? 'true' : undefined}
        onclick={() => onSelectEntry(entry.id)}
      >
        {#if entry.showImage}
          <span class="scene-editor-navigator-portrait" aria-hidden="true">
            {#if entry.imageUrl}<img src={entry.imageUrl} alt="" />{:else}{entry.title.slice(0, 1)}{/if}
          </span>
        {/if}
        <span class="scene-editor-navigator-item-main">
          <b>{entry.title}</b>
          {#if entry.meta}<span>{entry.meta}</span>{/if}
        </span>
        <span class="scene-editor-navigator-item-side">
          <span class="scene-editor-navigator-when">{entry.when}</span>
          {#if entry.live}
            <span class="scene-editor-navigator-live" data-testid="scene-editor-live-badge">
              <i aria-hidden="true"></i>на столе
            </span>
          {/if}
        </span>
      </button>
    {:else}
      {#if loadState === 'loading'}
        {#each { length: PLACEHOLDER_ROWS }, index (index)}
          <div class="scene-editor-navigator-placeholder" aria-hidden="true"><i></i><i></i></div>
        {/each}
      {:else if loadState === 'error'}
        <div class="scene-editor-navigator-empty">
          <StatusMessage tone="error" data-testid="scene-editor-list-error">Список не загрузился.</StatusMessage>
        </div>
      {:else if !isNewDraft}
        <div class="scene-editor-navigator-empty">
          <StatusMessage data-testid="scene-editor-list-empty">
            {isFiltered ? 'Ничего не нашлось. Попробуй другое название или сбрось фильтр.' : listText.empty}
          </StatusMessage>
        </div>
      {/if}
    {/each}
  </div>
</aside>

<style>
  .scene-editor-navigator-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .scene-editor-navigator-item:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .scene-editor-navigator-find {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .scene-editor-navigator-list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0 -4px;
    padding: 4px;
  }

  .scene-editor-navigator-item {
    flex: none;
    width: 100%;
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    text-align: left;
    transition:
      box-shadow 0.2s,
      background 0.2s;
  }

  .scene-editor-navigator-item.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);

    .scene-editor-navigator-item-main span {
      color: var(--text-2);
    }
  }

  .scene-editor-navigator-item:disabled {
    cursor: default;
  }

  .scene-editor-navigator-portrait {
    flex: none;
    width: 32px;
    height: 42px;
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

  .scene-editor-navigator-item-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      color: var(--text-title);
      font: 500 15px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    span {
      color: var(--text-muted);
      font: 400 12px/1.3 var(--font-text);
    }
  }

  .scene-editor-navigator-item-side {
    flex: none;
    align-self: stretch;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: space-between;
    gap: 4px;
  }

  .scene-editor-navigator-when,
  .scene-editor-navigator-live {
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .scene-editor-navigator-when {
    color: var(--text-muted);
  }

  .scene-editor-navigator-live {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--red-text);

    i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }
  }

  .scene-editor-navigator-empty {
    margin-top: 8px;

    :global(.status-message) {
      justify-content: center;
      text-align: center;
    }
  }

  .scene-editor-navigator-placeholder {
    flex: none;
    height: 56px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    padding: 0 12px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);

    i {
      width: 60%;
      height: 12px;
      background: var(--line);
      animation: scene-editor-placeholder-pulse 1.6s ease-in-out infinite alternate;
    }

    i:last-child {
      width: 40%;
      height: 8px;
    }
  }

  @keyframes scene-editor-placeholder-pulse {
    from {
      opacity: 0.4;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .scene-editor-navigator-placeholder {
      i {
        animation: none;
      }
    }
  }

  @media (hover: hover) {
    .scene-editor-navigator-item:hover:not(.is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    }
  }
</style>

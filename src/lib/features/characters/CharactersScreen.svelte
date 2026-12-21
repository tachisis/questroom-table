<script lang="ts">
  import { onMount } from 'svelte'
  import { PLAYERS } from '../../auth/profiles.ts'
  import { router } from '../../router/router.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import { downloadSceneEditorAsset } from '../../repositories/scene-editor.ts'
  import {
    deleteCharacter,
    listCharacters,
    readCharacterSecrets,
    saveCharacter,
    watchCharacters,
    type Dossier,
    type CharacterSecret,
  } from '../../repositories/characters.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import ImageUpload from '../../ui/ImageUpload.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { characterDisplayName } from './display-name.ts'
  import { prepareImage } from '../scene-editor/image-processing.ts'
  import './characters.css'

  let { profileId }: { profileId: string } = $props()
  const master = $derived(profileId === 'master')
  const statuses = { alive: 'Жив', dead: 'Мёртв', unknown: 'Неизвестно' }
  const categories = { npc: 'NPC', alive: 'Живые', dead: 'Мёртвые', unknown: 'Неизвестно' }
  const filters = Object.keys(categories) as (keyof typeof categories)[]
  const DELETE_CONFIRM_MS = 4000
  let catalog = $state<Dossier[]>([])
  let active = $state<string[]>([])
  let query = $state('')
  let selected = $state('')
  let pinned = $state('')
  let draft = $state<Dossier | null>(null)
  let secrets = $state<CharacterSecret[]>([])
  let entries = $state<CharacterSecret[]>([])
  let file = $state<File | null>(null)
  let relationQuery = $state('')
  let error = $state('')
  let busy = $state(false)
  let loading = $state(true)
  let ready = $state(false)
  // Navigation waiting for the master to confirm that unsaved edits may be dropped
  let leaveRequest = $state<(() => void) | null>(null)
  let deleteArmed = $state(false)
  let deleteArmTimer: ReturnType<typeof setTimeout> | undefined
  let originalSecrets: CharacterSecret[] = []
  let initial = ''
  let version = 0
  let request = 0
  const portraits = $state<Record<string, string>>({})
  const current = $derived(catalog.find((c) => c.id === selected))
  const shown = $derived(draft ?? current)
  // Case-insensitive and «ё» = «е», so «Василиса» or «федор» finds what the master typed
  function normalize(value: string) {
    return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е')
  }
  const search = $derived(normalize(query))
  function matches(c: Dossier) {
    return !!search && [c.name, c.alias].some((v) => normalize(v).includes(search))
  }
  function belongs(c: Dossier, key: string) {
    return key === 'npc' ? c.kind === 'npc' : c.status === key
  }
  // «NPC» narrows the result; the status filters add up: «Живые» + «Мёртвые» shows both
  function passesFilters(c: Dossier) {
    if (active.includes('npc') && c.kind !== 'npc') return false
    const statuses = active.filter((key) => key !== 'npc')
    return !statuses.length || statuses.includes(c.status)
  }
  const filtered = $derived(catalog.filter((c) => c.id === pinned || passesFilters(c)))
  // Search narrows the grid as the master types: cards that do not match are hidden
  const visible = $derived(search ? filtered.filter((c) => c.id === pinned || matches(c)) : filtered)
  const hits = $derived(filtered.filter(matches))
  const dirty = $derived(!!draft && (!!file || JSON.stringify([draft, entries]) !== initial))
  // Runs proceed now, or after the master agrees to drop unsaved edits
  function guardLeave(proceed: () => void) {
    if (busy) return
    if (dirty) leaveRequest = proceed
    else proceed()
  }
  function discardAndLeave() {
    const proceed = leaveRequest
    leaveRequest = null
    closeForm()
    proceed?.()
  }
  function closeForm() {
    draft = null
    file = null
    entries = []
    relationQuery = ''
    error = ''
    disarmDelete()
  }
  function disarmDelete() {
    clearTimeout(deleteArmTimer)
    deleteArmTimer = undefined
    deleteArmed = false
  }
  function selectCharacter(id: string) {
    guardLeave(() => {
      closeForm()
      selected = id
      void loadSecrets()
    })
  }
  function applyFilters(key?: string) {
    guardLeave(() => {
      const hadSearch = !!search
      const before = selected
      closeForm()
      if (key === 'all') {
        active = []
        query = ''
      } else if (key) active = active.includes(key) ? active.filter((k) => k !== key) : [...active, key]
      pinned = ''
      if (!key) {
        // The query changed: one match opens, an open card that still matches stays, a cleared query closes
        if (!search) selected = ''
        else if (hits.length === 1) selected = hits[0].id
        else if (!hits.some((c) => c.id === selected)) selected = ''
      } else if (key === 'all' && hadSearch) {
        selected = ''
      } else if (!(search ? hits : filtered).some((c) => c.id === selected)) {
        // A filter changed: the dossier stays open while its card is still in the result
        selected = hits.length === 1 ? hits[0].id : ''
      }
      if (selected !== before) void loadSecrets()
    })
  }
  async function loadSecrets() {
    const token = ++request
    ready = false
    secrets = []
    if (!selected) return
    try {
      const result = await readCharacterSecrets(supabase, selected)
      if (token === request) {
        secrets = result
        ready = true
      }
    } catch {
      if (token === request) error = 'Не удалось загрузить тайны.'
    }
  }
  const pending = new Set<string>()
  async function loadPortrait(path: string) {
    if (portraits[path] || pending.has(path)) return
    pending.add(path)
    try {
      const blob = await downloadSceneEditorAsset(supabase, 'portraits', path)
      if (catalog.some((c) => c.portrait_path === path)) portraits[path] = URL.createObjectURL(blob)
    } catch {
      /* The silhouette remains visible until the next refresh. */
    } finally {
      pending.delete(path)
    }
  }
  async function refreshCatalog() {
    const token = ++version
    void loadSecrets()
    try {
      const data = await listCharacters(supabase)
      if (token !== version) return
      catalog = data
      if (!current && !draft) selected = ''
      for (const path of Object.keys(portraits))
        if (!data.some((c) => c.portrait_path === path)) {
          URL.revokeObjectURL(portraits[path])
          delete portraits[path]
        }
      for (const c of data) if (c.portrait_path) void loadPortrait(c.portrait_path)
    } catch {
      if (token === version) error = 'Не удалось загрузить каталог.'
    } finally {
      if (token === version) loading = false
    }
  }
  function clearSecrets() {
    request++
    ready = false
    secrets = []
  }
  onMount(() => {
    window.addEventListener('offline', clearSecrets)
    window.addEventListener('focus', refreshCatalog)
    router.setBeforeLeaveGuard((proceed) => {
      if (busy) return false
      if (!dirty) return true
      leaveRequest = proceed
      return false
    })
    void refreshCatalog()
    const stop = watchCharacters(supabase, profileId, refreshCatalog)
    window.addEventListener('online', refreshCatalog)
    return () => {
      version++
      request++
      stop()
      window.removeEventListener('offline', clearSecrets)
      window.removeEventListener('focus', refreshCatalog)
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('online', refreshCatalog)
      catalog = []
      clearTimeout(deleteArmTimer)
      Object.values(portraits).forEach((url) => URL.revokeObjectURL(url))
    }
  })
  function editCharacter(c?: Dossier) {
    guardLeave(() => openForm(c))
  }
  function openForm(c?: Dossier) {
    closeForm()
    draft = c
      ? $state.snapshot(c)
      : {
          id: '',
          kind: 'npc',
          npc_id: crypto.randomUUID(),
          profile_id: null,
          name: '',
          alias: '',
          age: '',
          occupation: '',
          role_description: '',
          portrait_path: null,
          biography: '',
          relations: [],
          status: 'unknown',
          in_scene: false,
        }
    entries = c ? $state.snapshot(secrets) : []
    originalSecrets = $state.snapshot(entries)
    initial = JSON.stringify([draft, entries])
  }
  async function submitCharacter() {
    if (!draft || busy) return
    if (!draft.name.trim() && !draft.alias.trim()) {
      error = 'Укажи ФИО или кличку.'
      return
    }
    if (entries.some((s) => !s.body.trim() || (s.visibility === 'selected' && !s.readers.length))) {
      error = 'Заполни тайны и выбери, кто их видит.'
      return
    }
    busy = true
    error = ''
    try {
      const photo = file ? await prepareImage(file, { maxBytes: 51200, maxDimension: 1920 }) : null
      const result = await saveCharacter(
        supabase,
        draft,
        entries.map((s) => ({ ...s, readers: s.visibility === 'selected' ? [...s.readers].sort() : [] })),
        originalSecrets,
        photo,
        draft.id ? (current?.portrait_path ?? null) : null,
      )
      closeForm()
      selected = pinned = result.id
      if (!result.cleaned) error = 'Досье сохранено, но старое фото осталось в хранилище.'
      await refreshCatalog()
    } catch {
      error = 'Не удалось сохранить досье. Проверь фото. Если права изменились, открой досье заново.'
    } finally {
      busy = false
    }
  }
  // Second press of the same button deletes, like everywhere else on the site
  async function removeCharacter() {
    if (!current || busy) return
    if (!deleteArmed) {
      deleteArmed = true
      deleteArmTimer = setTimeout(disarmDelete, DELETE_CONFIRM_MS)
      return
    }
    disarmDelete()
    busy = true
    try {
      const cleaned = await deleteCharacter(supabase, current)
      closeForm()
      selected = pinned = ''
      if (!cleaned) error = 'Не удалось удалить старое фото.'
      await refreshCatalog()
    } catch {
      error = 'Не удалось удалить NPC. Проверь, нет ли его в готовой или активной сцене.'
    } finally {
      busy = false
    }
  }
  function secretAudience(secret: CharacterSecret) {
    if (secret.visibility === 'all') return 'Видят все'
    if (secret.visibility === 'master') return 'Только мастер'
    const names = PLAYERS.filter((p) => secret.readers.includes(p.id)).map((p) => p.name)
    return `Видят: ${names.join(', ')}`
  }
  const relatedCharacters = $derived(current ? catalog.filter((c) => current?.relations.includes(c.id)) : [])
</script>

{#snippet portrait(c: Dossier)}
  <div class="character-portrait" data-status={c.status}>
    {#if c.portrait_path && portraits[c.portrait_path]}<img
        src={portraits[c.portrait_path]}
        alt={characterDisplayName(c)}
      />
    {:else}<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <circle cx="60" cy="42" r="24" /><path d="M10 120 Q12 74 60 74 Q108 74 110 120Z" />
      </svg>{/if}
  </div>
{/snippet}
{#snippet filterOption(key: string, title: string, count: number, checked: boolean)}
  <!-- «Все персонажи» only resets; a refused change keeps the box as it was -->
  <CheckboxField
    {checked}
    {count}
    disabled={loading}
    data-filter={key === 'all' ? undefined : key}
    data-testid={key === 'all' ? 'character-reset' : undefined}
    onchange={() => applyFilters(key)}
  >
    {title}
  </CheckboxField>
{/snippet}
{#snippet icon(path: string)}
  <svg class="character-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path}></path></svg>
{/snippet}
<section class="character-catalog" data-testid="character-catalog">
  <aside class="character-pane character-filters">
    <span class="iridescent-border" aria-hidden="true"></span>
    <h2 class="character-block-title">Персонажи</h2>
    <label class="character-search">
      {@render icon('M20 20l-4.5-4.5M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0z')}
      <input
        class="character-input"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="ФИО или кличка"
        aria-label="Поиск персонажа"
        data-testid="character-search"
        value={query}
        disabled={!!draft || loading}
        oninput={(e) => {
          query = e.currentTarget.value
          applyFilters()
        }}
        onkeydown={(e) => {
          if (e.key === 'Escape' && query) {
            query = ''
            applyFilters()
          }
        }}
      />
      {#if query}
        <button
          class="character-search-clear"
          type="button"
          aria-label="Очистить поиск"
          title="Очистить поиск"
          data-testid="character-search-clear"
          disabled={!!draft}
          onclick={() => {
            query = ''
            applyFilters()
          }}
        >
          {@render icon('M7 7l10 10M17 7L7 17')}
        </button>
      {/if}
    </label>
    <fieldset class="character-filter-list" disabled={loading}>
      <legend class="character-label">Показать</legend>
      {@render filterOption('all', 'Все персонажи', catalog.length, !active.length)}
      {#each filters as key}
        {@render filterOption(
          key,
          categories[key],
          catalog.filter((c) => belongs(c, key)).length,
          active.includes(key),
        )}
      {/each}
    </fieldset>
  </aside>
  <div class="character-pane character-list">
    <span class="iridescent-border" aria-hidden="true"></span>
    <header class="character-list-head">
      <h1 class="character-block-title">Досье / Список персонажей</h1>
      {#if master}<PrimaryButton
          size="small"
          data-testid="character-add"
          disabled={busy || loading}
          onclick={() => editCharacter()}
        >
          <span>+ Добавить</span>
        </PrimaryButton>{/if}
    </header>
    {#if error}<div class="character-notice" role="alert" data-testid="character-error">
        {error}
        <SecondaryButton
          onclick={() => {
            error = ''
            void refreshCatalog()
          }}
        >
          Обновить
        </SecondaryButton>
      </div>{/if}
    <div class="character-scroll">
      {#if loading}<p class="character-hint">Загрузка…</p>{:else if search && !hits.length}<p
          class="character-hint"
          data-testid="character-empty"
        >
          Персонаж не найден
        </p>{/if}
      <div class="character-grid">
        {#each visible as c (c.id)}
          <button
            class="character-card"
            data-testid="character-card"
            data-character-id={c.id}
            data-selected={selected === c.id}
            class:is-selected={selected === c.id}
            onclick={() => selectCharacter(c.id)}
          >
            {@render portrait(c)}
            <span class="character-card-body">
              <strong class="character-name">{characterDisplayName(c)}</strong>
              {#if c.name && c.alias}<span class="character-alias">{c.alias}</span>{/if}
              {#if c.role_description}<span class="character-role">{c.role_description}</span>{/if}
              <small class="character-kind">
                {c.kind === 'npc' ? 'NPC' : 'Игрок'}
                {#if c.status === 'dead'}<i
                    data-testid="character-dead-mark"
                    role="img"
                    aria-label={statuses.dead}
                    title={statuses.dead}
                  >
                    {@render icon('M12 3v18M7 8h10')}
                  </i>{/if}
              </small>
            </span>
          </button>
        {/each}
      </div>
    </div>
  </div>
  {#if shown}
    <aside class="character-pane character-dossier" data-testid="character-dossier">
      <span class="iridescent-border" aria-hidden="true"></span>
      <header class="character-dossier-head">
        <h2 class="character-label">{draft ? (draft.id ? 'Редактирование' : 'Новый персонаж') : 'Досье'}</h2>
        <div class="character-dossier-actions">
          {#if master && !draft && current}
            <button
              class="character-icon-button"
              aria-label="Редактировать досье"
              title="Редактировать досье"
              data-testid="character-edit"
              disabled={!ready}
              onclick={() => current && editCharacter(current)}
            >
              {@render icon('M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4')}
            </button>
          {/if}
          <button
            class="character-icon-button"
            aria-label="Закрыть"
            title="Закрыть"
            data-testid="character-close"
            onclick={() => {
              if (draft) guardLeave(closeForm)
              else selectCharacter('')
            }}
          >
            {@render icon('M6 6l12 12M18 6L6 18')}
          </button>
        </div>
      </header>
      <div class="character-scroll">
        {#if draft}
          <form
            class="character-form"
            onsubmit={(e) => {
              e.preventDefault()
              void submitCharacter()
            }}
          >
            <fieldset disabled={busy}>
              <div class="character-form-intro">
                <div class="character-form-column">
                  <label class="character-field">
                    <span class="character-label">ФИО</span>
                    <input class="character-input is-title" data-testid="character-name" bind:value={draft.name} />
                  </label>
                  <label class="character-field">
                    <span class="character-label">Кличка</span>
                    <input class="character-input" data-testid="character-alias" bind:value={draft.alias} />
                  </label>
                  <label class="character-field">
                    <span class="character-label">Описание роли в игре</span>
                    <input
                      class="character-input"
                      placeholder="Например, отец Ярцевых"
                      bind:value={draft.role_description}
                    />
                  </label>
                </div>
                <ImageUpload
                  label="Фото"
                  helperText="Перетащи сюда"
                  aspectRatio="3 / 4"
                  width="140px"
                  disabled={busy}
                  bind:file
                  imageSrc={draft.portrait_path ? portraits[draft.portrait_path] : null}
                  hasImage={!!draft.portrait_path || !!file}
                  onFileSelect={(f) => (file = f)}
                  onRemove={() => {
                    file = null
                    if (draft) draft.portrait_path = null
                  }}
                />
              </div>
              <div class="character-form-pair">
                <label class="character-field">
                  <span class="character-label">Возраст</span>
                  <input
                    class="character-input"
                    pattern="[0-9]+|неизвестен"
                    placeholder="Число или «неизвестен»"
                    bind:value={draft.age}
                  />
                </label>
                <label class="character-field">
                  <span class="character-label">Занятие</span>
                  <input class="character-input" bind:value={draft.occupation} />
                </label>
                <div class="character-field">
                  <span class="character-label">Тип</span>
                  <span class="character-static">{draft.kind === 'npc' ? 'NPC' : 'Игрок'}</span>
                </div>
                <label class="character-field">
                  <span class="character-label">Статус</span>
                  <span class="character-select">
                    <select class="character-input" bind:value={draft.status}>
                      {#each Object.entries(statuses) as [key, value]}<option value={key}>{value}</option>{/each}
                    </select>
                    {@render icon('M6 9l6 6 6-6')}
                  </span>
                </label>
              </div>
              <details class="character-relations-editor">
                <summary data-testid="character-relations">
                  <span class="character-label">Связи</span>
                  <span class="character-count">{draft.relations.length}</span>
                </summary>
                <input
                  class="character-input"
                  placeholder="Найти персонажа"
                  aria-label="Поиск связи"
                  bind:value={relationQuery}
                />
                <div class="character-check-list">
                  {#each catalog.filter((c) => c.id !== draft?.id && (c.name + ' ' + c.alias)
                        .toLowerCase()
                        .includes(relationQuery.toLowerCase())) as c}
                    <CheckboxField
                      data-relation-id={c.id}
                      checked={draft.relations.includes(c.id)}
                      onchange={(on) => {
                        if (draft)
                          draft.relations = on
                            ? [...draft.relations, c.id]
                            : draft.relations.filter((id) => id !== c.id)
                      }}
                    >
                      {characterDisplayName(c)}
                    </CheckboxField>
                  {/each}
                </div>
              </details>
              <label class="character-field">
                <span class="character-label">Биография</span>
                <textarea class="character-input" rows="5" bind:value={draft.biography}></textarea>
              </label>
              <div class="character-field">
                <span class="character-label">Тайна</span>
                {#each entries as entry, index (entry)}
                  <div class="character-secret is-editing">
                    <textarea
                      class="character-input"
                      required
                      rows="3"
                      aria-label="Тайна"
                      data-testid="character-secret-body"
                      bind:value={entry.body}></textarea>
                    <div class="character-secret-access">
                      <span class="character-select">
                        <select
                          class="character-input"
                          aria-label="Кто видит"
                          data-testid="character-visibility"
                          bind:value={entry.visibility}
                        >
                          <option value="master">Только мастер</option>
                          <option value="selected">Выбранные игроки</option>
                          <option value="all">Все</option>
                        </select>
                        {@render icon('M6 9l6 6 6-6')}
                      </span>
                      <SecondaryButton tone="danger" onclick={() => entries.splice(index, 1)}>Удалить</SecondaryButton>
                    </div>
                    {#if entry.visibility === 'selected'}
                      <div class="character-readers">
                        {#each PLAYERS as player}
                          <CheckboxField
                            data-profile-id={player.id}
                            checked={entry.readers.includes(player.id)}
                            onchange={(on) => {
                              entry.readers = on
                                ? [...entry.readers, player.id]
                                : entry.readers.filter((id) => id !== player.id)
                            }}
                          >
                            {player.name}
                          </CheckboxField>
                        {/each}
                      </div>
                    {/if}
                  </div>
                {/each}
                <SecondaryButton
                  data-testid="character-add-secret"
                  onclick={() => entries.push({ body: '', visibility: 'master', readers: [] })}
                >
                  + Добавить тайну
                </SecondaryButton>
              </div>
              <div class="character-form-actions">
                <PrimaryButton type="submit" data-testid="character-save" loading={busy}>
                  <span>Сохранить</span>
                </PrimaryButton>
                <SecondaryButton data-testid="character-cancel" onclick={() => guardLeave(closeForm)}>
                  Отмена
                </SecondaryButton>
              </div>
              {#if draft.id && draft.npc_id}
                <div class="character-danger">
                  <SecondaryButton
                    tone={deleteArmed ? 'confirm' : 'danger'}
                    data-testid="character-delete"
                    data-armed={deleteArmed}
                    disabled={current?.in_scene || !current}
                    onclick={removeCharacter}
                  >
                    {deleteArmed ? 'Точно удалить?' : 'Удалить персонажа'}
                  </SecondaryButton>
                  {#if current?.in_scene}<p class="character-hint">
                      NPC стоит в готовой или активной сцене. Сначала убери его оттуда.
                    </p>{/if}
                </div>
              {/if}
            </fieldset>
          </form>
        {:else if current}
          <div class="character-dossier-intro">
            <div class="character-dossier-names">
              <p class="character-dossier-name">{current.name || '—'}</p>
              <p class="character-alias">{current.alias || '—'}</p>
              <p class="character-role">{current.role_description || '—'}</p>
            </div>
            {@render portrait(current)}
          </div>
          <dl class="character-facts">
            <div>
              <dt class="character-label">Возраст</dt>
              <dd>{current.age || '—'}</dd>
            </div>
            <div>
              <dt class="character-label">Занятие</dt>
              <dd>{current.occupation || '—'}</dd>
            </div>
            <div>
              <dt class="character-label">Тип</dt>
              <dd>{current.kind === 'npc' ? 'NPC' : 'Игрок'}</dd>
            </div>
            <div>
              <dt class="character-label">Статус</dt>
              <dd class="character-status" data-status={current.status}>{statuses[current.status]}</dd>
            </div>
          </dl>
          <section class="character-section">
            <h3 class="character-label">Связи</h3>
            {#if relatedCharacters.length}
              <ul class="character-pills">
                {#each relatedCharacters as c (c.id)}<li class="character-pill">{characterDisplayName(c)}</li>{/each}
              </ul>
            {:else}<p class="character-text">—</p>{/if}
          </section>
          <section class="character-section">
            <h3 class="character-label">Биография</h3>
            <p class="character-text">{current.biography || '—'}</p>
          </section>
          <section class="character-section">
            <h3 class="character-label">Тайна</h3>
            {#each secrets as secret}
              <div
                class="character-secret"
                data-testid="character-secret-entry"
                data-visibility={master ? secret.visibility : undefined}
              >
                <p class="character-text" data-testid="character-secret">{secret.body}</p>
                {#if master}<small class="character-label">{secretAudience(secret)}</small>{/if}
              </div>
            {:else}<p class="character-text">{ready ? '—' : '…'}</p>{/each}
          </section>
        {/if}
      </div>
    </aside>
  {/if}
  {#if leaveRequest}
    <div
      class="character-confirm-overlay"
      data-testid="character-confirm-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="character-confirm-title"
    >
      <DialogPanel>
        <h2 id="character-confirm-title" class="dialog-title">Изменения не сохранены</h2>
        <p class="dialog-text">Сбросить правки досье, включая связи и доступ к тайнам?</p>
        <div class="character-form-actions">
          <SecondaryButton tone="danger" data-testid="character-confirm-discard" onclick={discardAndLeave}>
            Сбросить
          </SecondaryButton>
          <SecondaryButton data-testid="character-confirm-stay" onclick={() => (leaveRequest = null)}>
            Продолжить редактирование
          </SecondaryButton>
        </div>
      </DialogPanel>
    </div>
  {/if}
</section>

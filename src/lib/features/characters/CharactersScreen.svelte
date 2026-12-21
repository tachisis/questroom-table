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
  const search = $derived(query.trim().toLocaleLowerCase('ru'))
  function matches(c: Dossier) {
    return !!search && [c.name, c.alias].some((v) => v.toLocaleLowerCase('ru') === search)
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
  const hits = $derived(filtered.filter(matches))
  const visible = $derived([...hits, ...filtered.filter((c) => !matches(c))])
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
        // The query changed: one match opens, several wait for a click, none or a cleared query closes
        selected = hits.length === 1 ? hits[0].id : ''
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
      error = 'Укажите ФИО или кличку'
      return
    }
    if (entries.some((s) => !s.body.trim() || (s.visibility === 'selected' && !s.readers.length))) {
      error = 'Заполните тайны и выберите получателей.'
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
</script>

{#snippet portrait(c: Dossier)}
  <div class="character-portrait">
    {#if c.portrait_path && portraits[c.portrait_path]}<img
        src={portraits[c.portrait_path]}
        alt={characterDisplayName(c)}
      />
    {:else}<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <circle cx="60" cy="42" r="24" /><path d="M10 120 Q12 74 60 74 Q108 74 110 120Z" />
      </svg>{/if}
  </div>
{/snippet}
<section class="character-catalog" data-testid="character-catalog">
  <aside class="character-filters">
    <h2>Поиск</h2>
    <input
      type="search"
      placeholder="ФИО или кличка"
      aria-label="Поиск персонажа"
      data-testid="character-search"
      value={query}
      disabled={!!draft || loading}
      oninput={(e) => {
        query = e.currentTarget.value
        applyFilters()
      }}
    />
    <h2>Фильтры</h2>
    <button data-testid="character-reset" class:is-selected={!active.length} onclick={() => applyFilters('all')}>
      Все персонажи <span>{catalog.length}</span>
    </button>
    {#each filters as key}
      <button
        data-filter={key}
        aria-pressed={active.includes(key)}
        class:is-selected={active.includes(key)}
        onclick={() => applyFilters(key)}
      >
        {categories[key]} <span>{catalog.filter((c) => belongs(c, key)).length}</span>
      </button>
    {/each}
  </aside>
  <div class="character-list">
    <header>
      <h1>Досье / Список персонажей</h1>
      {#if master}<PrimaryButton
          size="small"
          data-testid="character-add"
          disabled={busy || loading}
          onclick={() => editCharacter()}
        >
          <span>+ Добавить</span>
        </PrimaryButton>{/if}
    </header>
    {#if error}<div role="alert" data-testid="character-error">
        {error}
        <button
          onclick={() => {
            error = ''
            void refreshCatalog()
          }}
        >
          Обновить
        </button>
      </div>{/if}
    {#if loading}<p>Загрузка…</p>{:else if search && !hits.length}<p data-testid="character-empty">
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
          <strong>{characterDisplayName(c)}</strong>
          {#if c.name && c.alias}<span>{c.alias}</span>{/if}
          <span>{c.role_description}</span>
          <small>{c.kind === 'npc' ? 'NPC' : 'Игрок'}</small>
        </button>
      {/each}
    </div>
  </div>
  {#if shown}
    <aside class="character-dossier" data-testid="character-dossier">
      <header>
        <h2>{draft ? (draft.id ? 'Редактирование' : 'Новый персонаж') : 'Досье'}</h2>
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
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 20h4L19 9l-4-4L4 16v4Z"></path>
                <path d="M13.5 6.5l4 4"></path>
              </svg>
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
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18"></path>
            </svg>
          </button>
        </div>
      </header>
      {#if draft}
        <form
          onsubmit={(e) => {
            e.preventDefault()
            void submitCharacter()
          }}
        >
          <fieldset disabled={busy}>
            <label>ФИО<input data-testid="character-name" bind:value={draft.name} /></label>
            <label>Кличка<input data-testid="character-alias" bind:value={draft.alias} /></label>
            <label>Описание роли в игре<input bind:value={draft.role_description} /></label>
            <ImageUpload
              label="Фотография"
              helperText="Выбери фото или перетащи сюда"
              aspectRatio="3 / 4"
              width="180px"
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
            <label>
              Возраст<input pattern="[0-9]+|неизвестен" placeholder="Число или неизвестен" bind:value={draft.age} />
            </label>
            <label>Занятие<input bind:value={draft.occupation} /></label>
            <span>Тип · {draft.kind === 'npc' ? 'NPC' : 'Игрок'}</span>
            <label>
              Статус<select bind:value={draft.status}>
                {#each Object.entries(statuses) as [key, value]}<option value={key}>{value}</option>{/each}
              </select>
            </label>
            <details>
              <summary data-testid="character-relations">Связи · {draft.relations.length}</summary>
              <input placeholder="Поиск связи" aria-label="Поиск связи" bind:value={relationQuery} />
              {#each catalog.filter((c) => c.id !== draft?.id && (c.name + ' ' + c.alias)
                    .toLowerCase()
                    .includes(relationQuery.toLowerCase())) as c}
                <label>
                  <input
                    type="checkbox"
                    data-relation-id={c.id}
                    checked={draft.relations.includes(c.id)}
                    onchange={(e) => {
                      if (draft)
                        draft.relations = e.currentTarget.checked
                          ? [...draft.relations, c.id]
                          : draft.relations.filter((id) => id !== c.id)
                    }}
                  />{characterDisplayName(c)}
                </label>
              {/each}
            </details>
            <label>Биография<textarea rows="4" bind:value={draft.biography}></textarea></label>
            <h2>Тайна</h2>
            {#each entries as entry, index (entry)}
              <div class="character-secret">
                <textarea required aria-label="Тайна" data-testid="character-secret-body" bind:value={entry.body}
                ></textarea>
                <select aria-label="Доступ" data-testid="character-visibility" bind:value={entry.visibility}>
                  <option value="master">Только мастер</option><option value="selected">Выбранные игроки</option><option
                    value="all"
                  >
                    Все
                  </option>
                </select>
                {#if entry.visibility === 'selected'}
                  {#each PLAYERS as player}<label>
                      <input
                        type="checkbox"
                        data-profile-id={player.id}
                        bind:group={entry.readers}
                        value={player.id}
                      />{player.name}
                    </label>{/each}
                {/if}
                <SecondaryButton tone="danger" onclick={() => entries.splice(index, 1)}>Удалить тайну</SecondaryButton>
              </div>
            {/each}
            <SecondaryButton
              data-testid="character-add-secret"
              onclick={() => entries.push({ body: '', visibility: 'master', readers: [] })}
            >
              + Добавить тайну
            </SecondaryButton>
            <div class="character-form-actions">
              <PrimaryButton type="submit" data-testid="character-save" loading={busy}>
                <span>Сохранить</span>
              </PrimaryButton>
              <SecondaryButton data-testid="character-cancel" onclick={() => guardLeave(closeForm)}>
                Отмена
              </SecondaryButton>
            </div>
            {#if draft.id && draft.npc_id}
              <SecondaryButton
                tone={deleteArmed ? 'confirm' : 'danger'}
                data-testid="character-delete"
                data-armed={deleteArmed}
                disabled={current?.in_scene || !current}
                onclick={removeCharacter}
              >
                {deleteArmed ? 'Точно удалить?' : 'Удалить персонажа'}
              </SecondaryButton>
              {#if current?.in_scene}<span>NPC стоит в готовой или активной сцене. Сначала убери его оттуда.</span>{/if}
            {/if}
          </fieldset>
        </form>
      {:else if current}
        <div class="character-dossier-intro">
          <dl>
            <dt>ФИО</dt>
            <dd>{current.name || '—'}</dd>
            <dt>Кличка</dt>
            <dd>{current.alias || '—'}</dd>
            <dt>Описание роли в игре</dt>
            <dd>{current.role_description || '—'}</dd>
          </dl>
          {@render portrait(current)}
        </div>
        <dl>
          <dt>Возраст</dt>
          <dd>{current.age || '—'}</dd>
          <dt>Занятие</dt>
          <dd>{current.occupation || '—'}</dd>
          <dt>Тип</dt>
          <dd>{current.kind === 'npc' ? 'NPC' : 'Игрок'}</dd>
          <dt>Статус</dt>
          <dd>{statuses[current.status]}</dd>
          <dt>Связи</dt>
          <dd>
            {catalog
              .filter((c) => current?.relations.includes(c.id))
              .map(characterDisplayName)
              .join(', ') || '—'}
          </dd>
          <dt>Биография</dt>
          <dd>{current.biography || '—'}</dd>
          <dt>Тайна</dt>
          {#each secrets as secret}<dd data-testid="character-secret">{secret.body}</dd>{:else}<dd>
              {ready ? '—' : '…'}
            </dd>{/each}
        </dl>
      {/if}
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

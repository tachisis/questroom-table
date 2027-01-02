<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { router } from '../../router/router.svelte.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { readFile, recall, startKeeping } from '../../stores/last-read.ts'
  import { supabase } from '../../supabase/client.ts'
  import { setNpcRevealed } from '../../repositories/game-table.ts'
  import { downloadSceneEditorAsset } from '../../repositories/scene-editor.ts'
  import {
    deleteCharacter,
    listCharacters,
    readCharacterSecrets,
    watchCharacters,
    type Dossier,
    type CharacterSecret,
  } from '../../repositories/characters.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CharacterCard from '../../ui/CharacterCard.svelte'
  import CharacterPortrait from '../../ui/CharacterPortrait.svelte'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import ConnectionWait from '../../ui/ConnectionWait.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import RevealButton from '../../ui/RevealButton.svelte'
  import SearchField from '../../ui/SearchField.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { characterDisplayName } from './display-name.ts'
  import { takeRequestedCharacter } from './requested-character.ts'
  import { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import LeaveDialog from '../../ui/LeaveDialog.svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { useCompactSteps } from '../compact/compact-nav.svelte.ts'
  import CharactersForm from './CharactersForm.svelte'
  import './characters.css'

  let { profileId }: { profileId: string } = $props()
  const master = $derived(profileId === 'master')
  const statuses = { alive: 'Жив', dead: 'Мёртв', unknown: 'Неизвестно' }
  const categories = { npc: 'NPC', alive: 'Живые', dead: 'Мёртвые', unknown: 'Неизвестно' }
  const filters = Object.keys(categories) as (keyof typeof categories)[]
  let catalog = $state<Dossier[]>([])
  let active = $state<string[]>([])
  let query = $state('')
  let selected = $state('')
  let pinned = $state('')
  // The form is open; its dossier has no id until the first save
  let isEditing = $state(false)
  // Grows with every opening: a form opened again starts anew
  let openings = $state(0)
  let secrets = $state<CharacterSecret[]>([])
  const SECRETS_ERROR = 'Не удалось загрузить тайны.'
  const LAST_READ_KEY = 'characters'
  const CATALOG_ERROR = 'Не удалось загрузить каталог.'
  let error = $state('')
  // Nothing has been read: a zero would look like lost characters
  const isUnread = $derived(!catalog.length && !!auth.connectionError)
  let busy = $state(false)
  let loading = $state(true)
  let ready = $state(false)
  const guard = new LeaveGuard()
  let version = 0
  let request = 0
  const portraits = $state<Record<string, string>>({})
  const current = $derived(catalog.find((c) => c.id === selected))
  // On a smartphone the dossier takes the place of the list, and «Back» returns to it (docs/smartphone.md)
  const compact = $derived(isWindowTooSmall())
  let filtersOpen = $state(false)
  useCompactSteps(
    () => compact,
    () => (current || isEditing ? 1 : 0),
    // A form of a new character has no dossier under it: «Back» closes the form
    () => (current ? selectCharacter('') : guard.leave(closeForm)),
  )
  // Case-insensitive and «ё» = «е», so «федор» finds what the master typed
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
  function closeForm() {
    isEditing = false
    error = ''
  }
  function selectCharacter(id: string) {
    guard.leave(() => {
      closeForm()
      selected = id
      void loadSecrets()
    })
  }
  // A single match opens by itself, but not on a smartphone: the dossier would take the screen while the name is
  // still being typed
  const onlyMatch = () => (!compact && hits.length === 1 ? hits[0].id : '')
  function applyFilters(key?: string) {
    guard.leave(() => {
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
        else if (onlyMatch()) selected = onlyMatch()
        else if (!hits.some((c) => c.id === selected)) selected = ''
      } else if (key === 'all' && hadSearch) {
        selected = ''
      } else if (!(search ? hits : filtered).some((c) => c.id === selected)) {
        // A filter changed: the dossier stays open while its card is still in the result
        selected = onlyMatch()
      }
      if (selected !== before) void loadSecrets()
    })
  }
  async function loadSecrets() {
    const token = ++request
    const keep = startKeeping()
    const key = `secrets:${selected}`
    const kept = recall<CharacterSecret[]>(key)
    ready = !!kept
    secrets = kept ?? []
    if (!selected) return
    try {
      const result = await readCharacterSecrets(supabase, selected)
      if (token === request) {
        keep(key, result)
        secrets = result
        ready = true
        if (error === SECRETS_ERROR) error = ''
      }
    } catch {
      if (token !== request) return
      const last = recall<CharacterSecret[]>(key)
      if (last) {
        secrets = last
        ready = true
      } else error = SECRETS_ERROR
    }
  }
  const pending = new Set<string>()
  async function loadPortrait(path: string) {
    if (portraits[path] || pending.has(path)) return
    pending.add(path)
    try {
      const blob = await readFile('portraits', path, () => downloadSceneEditorAsset(supabase, 'portraits', path))
      if (catalog.some((c) => c.portrait_path === path)) portraits[path] = URL.createObjectURL(blob)
    } catch {
      /* The silhouette remains visible until the next refresh. */
    } finally {
      pending.delete(path)
    }
  }
  async function refreshCatalog() {
    const token = ++version
    const keep = startKeeping()
    void loadSecrets()
    if (!catalog.length) showKept()
    try {
      const data = await listCharacters(supabase)
      if (token !== version) return
      keep(LAST_READ_KEY, data)
      showCatalog(data)
    } catch {
      if (token !== version) return
      if (!catalog.length) showKept()
      // What is on the screen stays, and the strip under the header says why it is not fresh
      if (!catalog.length || !auth.connectionError) error = CATALOG_ERROR
    } finally {
      if (token === version) loading = false
    }
  }
  // Without a connection: what the catalog had when it was closed
  function showKept() {
    const kept = recall<Dossier[]>(LAST_READ_KEY)
    if (!kept) return
    showCatalog(kept)
    loading = false
  }
  function showCatalog(data: Dossier[]) {
    catalog = data
    if (error === CATALOG_ERROR) error = ''
    const requested = takeRequestedCharacter()
    if (requested) {
      const id = data.find((c) =>
        'npcId' in requested ? c.npc_id === requested.npcId : c.profile_id === requested.profileId,
      )?.id
      if (id) selectCharacter(id)
    }
    if (!current && !isEditing) selected = ''
    for (const path of Object.keys(portraits))
      if (!data.some((c) => c.portrait_path === path)) {
        URL.revokeObjectURL(portraits[path])
        delete portraits[path]
      }
    for (const c of data) if (c.portrait_path) void loadPortrait(c.portrait_path)
  }
  $effect(() => guard.resume())

  // The connection is back. The first reading is onMount's
  const reconnectionsAtStart = auth.reconnections
  $effect(() => {
    if (auth.reconnections !== reconnectionsAtStart) untrack(() => void refreshCatalog())
  })

  onMount(() => {
    window.addEventListener('focus', refreshCatalog)
    router.setBeforeLeaveGuard(guard.allows)
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.isUnsaved) event.preventDefault()
    }
    window.addEventListener('beforeunload', askBeforeUnload)
    void refreshCatalog()
    const stop = watchCharacters(supabase, profileId, refreshCatalog)
    window.addEventListener('online', refreshCatalog)
    return () => {
      version++
      request++
      stop()
      window.removeEventListener('focus', refreshCatalog)
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', askBeforeUnload)
      window.removeEventListener('online', refreshCatalog)
      catalog = []
      Object.values(portraits).forEach((url) => URL.revokeObjectURL(url))
    }
  })
  function openForm(id: string) {
    guard.leave(() => {
      closeForm()
      if (!id) selected = ''
      isEditing = true
      openings += 1
    })
  }
  async function removeCharacter() {
    if (!current) return
    try {
      const cleaned = await deleteCharacter(supabase, current)
      closeForm()
      selected = pinned = ''
      if (!cleaned) error = 'Не удалось удалить старое фото.'
      await refreshCatalog()
    } catch {
      error = 'Не удалось удалить NPC. Проверь, нет ли его в готовой или активной сцене.'
    }
  }
  // Applies at once, without the form: opening an NPC is an event of the game
  async function toggleRevealed() {
    if (!current?.npc_id || busy) return
    busy = true
    error = ''
    try {
      await setNpcRevealed(supabase, current.npc_id, !current.revealed)
      await refreshCatalog()
    } catch {
      error = 'Не удалось изменить видимость персонажа. Попробуй ещё раз.'
    } finally {
      busy = false
    }
  }
  function secretAudience(secret: CharacterSecret) {
    if (secret.visibility === 'all') return 'Видят все'
    if (secret.visibility === 'master') return 'Только мастер'
    const names = profiles.players.filter((p) => secret.readers.includes(p.id)).map((p) => p.name)
    return [names.length ? `Видят: ${names.join(', ')}` : '', archivedReaders(secret)].filter(Boolean).join('. ')
  }
  // They keep the access for the day they return, but cannot be chosen
  function archivedReaders(secret: CharacterSecret) {
    const names = secret.readers.flatMap((id) => (profiles.find(id)?.isArchived ? [profiles.nameOf(id)] : []))
    return names.length ? `Доступ сохранён у убранных из игры: ${names.join(', ')}` : ''
  }
  const relatedCharacters = $derived(current ? catalog.filter((c) => current?.relations.includes(c.id)) : [])
</script>

{#snippet filterOption(key: string, title: string, characters: Dossier[], checked: boolean)}
  <!-- «Все персонажи» only resets; a refused change keeps the box as it was -->
  <CheckboxField
    {checked}
    count={isUnread ? undefined : characters.length}
    disabled={loading}
    data-filter={key === 'all' ? undefined : key}
    data-testid={key === 'all' ? 'character-reset' : undefined}
    onchange={() => applyFilters(key)}
  >
    {title}
  </CheckboxField>
{/snippet}
<section class="character-catalog" data-testid="character-catalog">
  <aside
    class="character-pane character-filters"
    inert={compact && (!!current || isEditing)}
    onfocusin={({ target }) => {
      // With the keyboard up open filters would leave no room for what the search finds
      if (compact && target instanceof HTMLInputElement && target.type !== 'checkbox') filtersOpen = false
    }}
  >
    <span class="iridescent-border" aria-hidden="true"></span>
    <BlockTitle>Персонажи</BlockTitle>
    <SearchField
      label="Поиск персонажа"
      placeholder="ФИО или кличка"
      data-testid="character-search"
      value={query}
      disabled={isEditing || loading}
      onsearch={(value) => {
        query = value
        applyFilters()
      }}
    />
    {#if compact}
      <SecondaryButton
        wide
        data-testid="character-filters-toggle"
        aria-expanded={filtersOpen}
        onclick={() => (filtersOpen = !filtersOpen)}
      >
        <Icon name={filtersOpen ? 'up' : 'down'} />Фильтры{active.length ? ` · ${active.length}` : ''}
      </SecondaryButton>
    {/if}
    {#if !compact || filtersOpen}
      <fieldset class="character-filter-list" disabled={loading}>
        <FieldLabel as="legend">Показать</FieldLabel>
        {@render filterOption('all', 'Все персонажи', catalog, !active.length)}
        {#each filters as key}
          {@render filterOption(
            key,
            categories[key],
            catalog.filter((c) => belongs(c, key)),
            active.includes(key),
          )}
        {/each}
      </fieldset>
    {/if}
  </aside>
  <div class="character-pane character-list" inert={compact && (!!current || isEditing)}>
    <span class="iridescent-border" aria-hidden="true"></span>
    <header class="character-list-head">
      <BlockTitle as="h1">Досье / Список персонажей</BlockTitle>
      {#if master && !compact}<PrimaryButton
          size="small"
          data-testid="character-add"
          disabled={busy || loading}
          onclick={() => openForm('')}
        >
          <span>+ Добавить</span>
        </PrimaryButton>{/if}
    </header>
    {#if error}
      <NoticeBox role="alert" data-testid="character-error">
        {error}
        {#snippet actions()}
          {#if auth.connectionError}<ConnectionWait />{:else}
            <SecondaryButton
              onclick={() => {
                error = ''
                void refreshCatalog()
              }}
            >
              Обновить
            </SecondaryButton>
          {/if}
        {/snippet}
      </NoticeBox>
    {/if}
    <div class="character-scroll">
      {#if loading}<StatusMessage>Загрузка…</StatusMessage>{:else if search && !hits.length}<StatusMessage
          data-testid="character-empty"
        >
          Персонаж не найден
        </StatusMessage>{/if}
      <div class="character-grid">
        {#each visible as c (c.id)}
          <CharacterCard
            name={characterDisplayName(c)}
            alias={c.name ? c.alias : null}
            role={c.role_description}
            kind={c.kind === 'npc' ? 'npc' : 'player'}
            dead={c.status === 'dead'}
            concealed={!c.revealed}
            selected={selected === c.id}
            portraitUrl={c.portrait_path ? portraits[c.portrait_path] : null}
            data-testid="character-card"
            data-character-id={c.id}
            data-selected={selected === c.id}
            data-revealed={c.revealed}
            onclick={() => selectCharacter(c.id)}
          />
        {/each}
      </div>
    </div>
  </div>
  {#if isEditing || current}
    <aside class="character-pane character-dossier" data-testid="character-dossier">
      <span class="iridescent-border" aria-hidden="true"></span>
      <header class="character-dossier-head">
        <FieldLabel as="h2">{isEditing ? (current ? 'Редактирование' : 'Новый персонаж') : 'Досье'}</FieldLabel>
        <div class="character-dossier-actions">
          {#if master && !compact && !isEditing && current}
            <IconButton
              icon="edit"
              label="Редактировать досье"
              data-testid="character-edit"
              disabled={!ready}
              onclick={() => openForm(selected)}
            />
          {/if}
          <IconButton
            icon="close"
            label="Закрыть"
            data-testid="character-close"
            onclick={() => {
              if (isEditing) guard.leave(closeForm)
              else selectCharacter('')
            }}
          />
        </div>
      </header>
      {#if isEditing}
        {#key openings}
          <CharactersForm
            initial={current}
            initialSecrets={current ? secrets : []}
            dossier={current}
            {catalog}
            {portraits}
            {statuses}
            {archivedReaders}
            {guard}
            oncreated={(id) => (selected = pinned = id)}
            onsaved={async (hasLeftover) => {
              error = hasLeftover ? 'Досье сохранено, но старое фото осталось в хранилище.' : ''
              await refreshCatalog()
            }}
            ondelete={removeCharacter}
            onclose={() => guard.leave(closeForm)}
          />
        {/key}
      {:else if current}
        <div class="character-scroll">
          {#if master && current.kind === 'npc'}
            <div class="character-access">
              <StatusMessage tone={current.revealed ? 'info' : 'hint'} data-testid="character-access">
                {current.revealed ? 'Игроки видят это досье.' : 'Скрыт от игроков.'}
              </StatusMessage>
              {#if compact}
                {#key current.id}
                  <RevealButton
                    isOpen={current.revealed}
                    {busy}
                    testId="character-reveal"
                    onpress={() => void toggleRevealed()}
                  />
                {/key}
              {:else}
                <SecondaryButton data-testid="character-reveal" disabled={busy} onclick={() => void toggleRevealed()}>
                  <Icon name={current.revealed ? 'eye-off' : 'eye'} />
                  {current.revealed ? 'Скрыть' : 'Открыть игрокам'}
                </SecondaryButton>
              {/if}
            </div>
          {/if}
          <div class="character-dossier-intro">
            <div class="character-dossier-names">
              <p class="character-dossier-name">{current.name || '—'}</p>
              <p class="character-alias">{current.alias || '—'}</p>
              <p class="character-role">{current.role_description || '—'}</p>
            </div>
            <CharacterPortrait
              url={current.portrait_path ? portraits[current.portrait_path] : null}
              alt={characterDisplayName(current)}
              dead={current.status === 'dead'}
            />
          </div>
          <dl class="character-facts">
            <div>
              <FieldLabel as="dt">Возраст</FieldLabel>
              <dd>{current.age || '—'}</dd>
            </div>
            <div>
              <FieldLabel as="dt">Занятие</FieldLabel>
              <dd>{current.occupation || '—'}</dd>
            </div>
            <div>
              <FieldLabel as="dt">Тип</FieldLabel>
              <dd>{current.kind === 'npc' ? 'NPC' : 'Игрок'}</dd>
            </div>
            <div>
              <FieldLabel as="dt">Статус</FieldLabel>
              <dd class="character-status" data-status={current.status}>{statuses[current.status]}</dd>
            </div>
          </dl>
          <section class="character-section">
            <FieldLabel as="h3">Связи</FieldLabel>
            {#if relatedCharacters.length}
              <PillList>
                {#each relatedCharacters as c (c.id)}<Pill>{characterDisplayName(c)}</Pill>{/each}
              </PillList>
            {:else}<p class="character-text">—</p>{/if}
          </section>
          <section class="character-section">
            <FieldLabel as="h3">Биография</FieldLabel>
            <p class="character-text">{current.biography || '—'}</p>
          </section>
          <section class="character-section">
            <FieldLabel as="h3">Тайна</FieldLabel>
            {#each secrets as secret}
              <div
                class="character-secret"
                data-testid="character-secret-entry"
                data-visibility={master ? secret.visibility : undefined}
              >
                <p class="character-text" data-testid="character-secret">{secret.body}</p>
                {#if master}<FieldLabel as="small" tone={secret.visibility === 'all' ? 'info' : 'alert'} wrap>
                    {secretAudience(secret)}
                  </FieldLabel>{/if}
              </div>
            {:else}<p class="character-text">{ready ? '—' : '…'}</p>{/each}
          </section>
        </div>
      {/if}
    </aside>
  {/if}
  {#if guard.pending}
    <LeaveDialog
      text="Правки в досье не сохранены. Сохранить их?"
      saving={guard.saving}
      onsave={() => void guard.save()}
      ondiscard={() => guard.discard()}
      onstay={() => guard.stay()}
    />
  {/if}
</section>

<script lang="ts">
  import { onMount } from 'svelte'
  import { router } from '../../router/router.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import { setNpcRevealed } from '../../repositories/game-table.ts'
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
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CharacterCard from '../../ui/CharacterCard.svelte'
  import CharacterPortrait from '../../ui/CharacterPortrait.svelte'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import ImageUpload from '../../ui/ImageUpload.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SearchField from '../../ui/SearchField.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { characterDisplayName } from './display-name.ts'
  import { takeRequestedCharacter } from './requested-character.ts'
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
      const requested = takeRequestedCharacter()
      if (requested) {
        const id = data.find((c) =>
          'npcId' in requested ? c.npc_id === requested.npcId : c.profile_id === requested.profileId,
        )?.id
        if (id) selectCharacter(id)
      }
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
          revealed: false,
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
<section class="character-catalog" data-testid="character-catalog">
  <aside class="character-pane character-filters">
    <span class="iridescent-border" aria-hidden="true"></span>
    <BlockTitle>Персонажи</BlockTitle>
    <SearchField
      label="Поиск персонажа"
      placeholder="ФИО или кличка"
      data-testid="character-search"
      value={query}
      disabled={!!draft || loading}
      onsearch={(value) => {
        query = value
        applyFilters()
      }}
    />
    <fieldset class="character-filter-list" disabled={loading}>
      <FieldLabel as="legend">Показать</FieldLabel>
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
      <BlockTitle as="h1">Досье / Список персонажей</BlockTitle>
      {#if master}<PrimaryButton
          size="small"
          data-testid="character-add"
          disabled={busy || loading}
          onclick={() => editCharacter()}
        >
          <span>+ Добавить</span>
        </PrimaryButton>{/if}
    </header>
    {#if error}
      <NoticeBox role="alert" data-testid="character-error">
        {error}
        {#snippet actions()}
          <SecondaryButton
            onclick={() => {
              error = ''
              void refreshCatalog()
            }}
          >
            Обновить
          </SecondaryButton>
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
  {#if shown}
    <aside class="character-pane character-dossier" data-testid="character-dossier">
      <span class="iridescent-border" aria-hidden="true"></span>
      <header class="character-dossier-head">
        <FieldLabel as="h2">{draft ? (draft.id ? 'Редактирование' : 'Новый персонаж') : 'Досье'}</FieldLabel>
        <div class="character-dossier-actions">
          {#if master && !draft && current}
            <IconButton
              icon="edit"
              label="Редактировать досье"
              data-testid="character-edit"
              disabled={!ready}
              onclick={() => current && editCharacter(current)}
            />
          {/if}
          <IconButton
            icon="close"
            label="Закрыть"
            data-testid="character-close"
            onclick={() => {
              if (draft) guardLeave(closeForm)
              else selectCharacter('')
            }}
          />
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
                    <FieldLabel>ФИО</FieldLabel>
                    <TextInput variant="title" data-testid="character-name" bind:value={draft.name} />
                  </label>
                  <label class="character-field">
                    <FieldLabel>Кличка</FieldLabel>
                    <TextInput data-testid="character-alias" bind:value={draft.alias} />
                  </label>
                  <label class="character-field">
                    <FieldLabel>Описание роли в игре</FieldLabel>
                    <TextInput placeholder="Например, сосед главного героя" bind:value={draft.role_description} />
                  </label>
                </div>
                <ImageUpload
                  label="Фото"
                  testId="character-portrait-upload"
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
                  <FieldLabel>Возраст</FieldLabel>
                  <TextInput pattern="[0-9]+|неизвестен" placeholder="Число или «неизвестен»" bind:value={draft.age} />
                </label>
                <label class="character-field">
                  <FieldLabel>Занятие</FieldLabel>
                  <TextInput bind:value={draft.occupation} />
                </label>
                <div class="character-field">
                  <FieldLabel>Тип</FieldLabel>
                  <span class="character-static">{draft.kind === 'npc' ? 'NPC' : 'Игрок'}</span>
                </div>
                <label class="character-field">
                  <FieldLabel>Статус</FieldLabel>
                  <SelectField bind:value={draft.status}>
                    {#each Object.entries(statuses) as [key, value]}<option value={key}>{value}</option>{/each}
                  </SelectField>
                </label>
              </div>
              <details class="character-relations-editor">
                <summary data-testid="character-relations">
                  <FieldLabel>Связи</FieldLabel>
                  <span class="character-count">{draft.relations.length}</span>
                </summary>
                <TextInput placeholder="Найти персонажа" aria-label="Поиск связи" bind:value={relationQuery} />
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
                <FieldLabel>Биография</FieldLabel>
                <TextArea rows={5} bind:value={draft.biography} />
              </label>
              <div class="character-field">
                <FieldLabel>Тайна</FieldLabel>
                {#each entries as entry, index (entry)}
                  <div class="character-secret is-editing">
                    <TextArea
                      required
                      rows={3}
                      aria-label="Тайна"
                      data-testid="character-secret-body"
                      bind:value={entry.body}
                    />
                    <div class="character-secret-access">
                      <SelectField
                        aria-label="Кто видит"
                        data-testid="character-visibility"
                        bind:value={entry.visibility}
                      >
                        <option value="master">Только мастер</option>
                        <option value="selected">Выбранные игроки</option>
                        <option value="all">Все</option>
                      </SelectField>
                      <SecondaryButton tone="danger" onclick={() => entries.splice(index, 1)}>Удалить</SecondaryButton>
                    </div>
                    {#if entry.visibility === 'selected'}
                      <div class="character-readers">
                        {#each profiles.players as player (player.id)}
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
                      {#if archivedReaders(entry)}
                        <StatusMessage data-testid="character-archived-readers">{archivedReaders(entry)}</StatusMessage>
                      {/if}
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
              {#if !draft.id}
                <StatusMessage>Новый NPC скрыт от игроков. Открыть его можно в досье или на столе.</StatusMessage>
              {/if}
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
                  {#if current?.in_scene}<StatusMessage>
                      NPC стоит в готовой или активной сцене. Сначала убери его оттуда.
                    </StatusMessage>{/if}
                </div>
              {/if}
            </fieldset>
          </form>
        {:else if current}
          {#if master && current.kind === 'npc'}
            <div class="character-access">
              <StatusMessage tone={current.revealed ? 'info' : 'hint'} data-testid="character-access">
                {current.revealed ? 'Игроки видят это досье.' : 'Скрыт от игроков.'}
              </StatusMessage>
              <SecondaryButton data-testid="character-reveal" disabled={busy} onclick={() => void toggleRevealed()}>
                <Icon name={current.revealed ? 'eye-off' : 'eye'} />
                {current.revealed ? 'Скрыть' : 'Открыть игрокам'}
              </SecondaryButton>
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

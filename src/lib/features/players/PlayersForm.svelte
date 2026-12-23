<script lang="ts">
  // A new player, or the profile of an active one (docs/players.md, sections 3–5)
  import { untrack } from 'svelte'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import {
    archivePlayer,
    createPlayer,
    listPlayers,
    newPlayerId,
    setPlayerPassword,
    updatePlayer,
    type Player,
    type PlayerForm,
  } from '../../repositories/players.ts'
  import { supabase } from '../../supabase/client.ts'
  import { AppError } from '../../supabase/errors.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import ProfileIcon from '../../ui/ProfileIcon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { PLAYER_ICONS, PROFILE_ICONS } from '../../ui/profile-icons.ts'
  import type { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import {
    describePlayerError,
    findNameProblem,
    generatePassword,
    IconFileError,
    MAX_NAME_LENGTH,
    MIN_PASSWORD_LENGTH,
    PASSWORD_SHORT,
    readIconFile,
  } from './player-form.ts'

  interface Props {
    // null: a new player
    player: Player | null
    active: Player[]
    removed: Player[]
    notice?: string
    guard: LeaveGuard
    reload: () => Promise<void>
    oncreated: (created: { id: ProfileId; name: string; password: string }) => void
    // notBlocked: the player is out, but Auth would still accept the password
    onremoved: (notBlocked: boolean) => void
    // The master leaves the form; asks about unsaved edits
    onclose: () => void
    // Everything is saved
    ondone: () => void
  }
  let { player, active, removed, notice, guard, reload, oncreated, onremoved, onclose, ondone }: Props = $props()

  const isNew = untrack(() => !player)
  const id = untrack(() => player?.id ?? null)
  const others = $derived(active.filter((other) => other.id !== id))
  const takenIcons = $derived(others.map((other) => other.icon))

  const start = untrack(() => ({
    name: player?.name ?? '',
    // null: the master has not touched the place, so it follows the list
    after: null as ProfileId | null,
    icon: player ? player.icon : (PLAYER_ICONS.find((key) => !takenIcons.includes(key)) ?? null),
    iconSvg: player?.iconSvg ?? null,
    password: player ? '' : generatePassword(),
  }))
  let saved = $state.raw(start)
  let draft = $state({ ...start })
  // Stays next to the set after the master has picked an icon of the set, to come back to it
  let ownIcon = $state(start.iconSvg)
  let saving = $state(false)
  let removing = $state(false)
  let error = $state('')
  let iconError = $state('')
  let nameMissing = $state(false)
  let passwordShort = $state(false)
  let nameField = $state<HTMLElement>()

  const busy = $derived(saving || removing)
  const name = $derived(draft.name.trim())
  const nameProblem = $derived(
    nameMissing ? 'Напиши имя игрока.' : findNameProblem(draft.name, [...others, ...removed]),
  )
  const presentPlace = $derived.by(() => {
    if (!id) return active.at(-1)?.id ?? ''
    return active[active.findIndex((other) => other.id === id) - 1]?.id ?? ''
  })
  const isPlaceKnown = $derived(draft.after === '' || others.some((other) => other.id === draft.after))
  const after = $derived(draft.after !== null && isPlaceKnown ? draft.after : presentPlace)
  const isProfileDirty = $derived(
    draft.name !== saved.name || draft.icon !== saved.icon || draft.iconSvg !== saved.iconSvg || after !== presentPlace,
  )
  const isPasswordDirty = $derived(draft.password !== saved.password)

  $effect(() =>
    guard.watch({
      isBusy: () => busy,
      isDirty: () => isProfileDirty || isPasswordDirty,
      errors: () => [error],
      save,
      discard: () => (draft = { ...saved }),
    }),
  )

  function isValid(): boolean {
    nameMissing = !name
    passwordShort = isNew || draft.password ? draft.password.length < MIN_PASSWORD_LENGTH : false
    if (nameProblem) nameField?.querySelector('input')?.focus()
    else if (!draft.icon && !draft.iconSvg) iconError = 'Выбери иконку.'
    return !nameProblem && !passwordShort && !!(draft.icon ?? draft.iconSvg)
  }

  // Without an answer the change may have been made: the list tells
  async function isDoneAnyway(cause: unknown, check: (players: Player[]) => boolean): Promise<boolean> {
    if (!(cause instanceof AppError) || (cause.kind !== 'network' && cause.kind !== 'unknown')) return false
    try {
      return check(await listPlayers(supabase))
    } catch {
      return false
    }
  }

  async function create(form: PlayerForm, password: string) {
    const newId = newPlayerId()
    try {
      await createPlayer(supabase, newId, form, password)
    } catch (cause) {
      if (!(await isDoneAnyway(cause, (players) => players.some((other) => other.id === newId)))) throw cause
    }
    void reload()
    // Whoever waited to leave stays: the password is shown only now
    guard.stay()
    oncreated({ id: newId, name: form.name, password })
  }

  // Resolves to true when the form has nothing more to say
  async function save(): Promise<boolean> {
    if (busy) return false
    error = ''
    if (!isValid()) return false
    const { icon, iconSvg, password } = draft
    const form: PlayerForm = { name, icon, iconSvg, after }
    let isProfileSaved = false
    saving = true
    try {
      if (!id) {
        await create(form, password)
        return false
      }
      if (isProfileDirty) {
        await updatePlayer(supabase, id, form)
        await reload()
        saved = { ...saved, name, icon, iconSvg }
        draft = { ...draft, name, after: null }
        isProfileSaved = true
      }
      if (password) {
        await setPlayerPassword(supabase, id, password)
        draft.password = ''
      }
      return true
    } catch (cause) {
      console.error(cause)
      error = describePlayerError(cause)
      const isPasswordSaved = cause instanceof AppError && cause.message === 'PLAYER_SESSIONS_OPEN'
      if (isProfileSaved && !isPasswordSaved) error = `Профиль сохранён, а пароль сменить не удалось. ${error}`
      void reload()
      return false
    } finally {
      saving = false
    }
  }

  async function submitForm(event: SubmitEvent) {
    event.preventDefault()
    if (await save()) ondone()
  }

  async function remove() {
    if (!id || busy) return
    error = ''
    removing = true
    let notBlocked = false
    try {
      await archivePlayer(supabase, id)
    } catch (cause) {
      console.error(cause)
      notBlocked =
        (cause instanceof AppError && cause.message === 'PLAYER_NOT_BLOCKED') ||
        (await isDoneAnyway(cause, (players) => players.some((other) => other.id === id && other.archivedAt)))
      if (!notBlocked) {
        error = describePlayerError(cause)
        removing = false
        return
      }
    }
    await reload()
    removing = false
    onremoved(notBlocked)
  }

  async function loadIcon(files: File[]) {
    iconError = ''
    try {
      ownIcon = await readIconFile(files[0])
      draft.icon = null
      draft.iconSvg = ownIcon
    } catch (cause) {
      console.error(cause)
      iconError = cause instanceof IconFileError ? cause.message : 'Файл не прочитался. Попробуй ещё раз.'
    }
  }

  function selectIcon(key: string | null) {
    iconError = ''
    draft.icon = key
    draft.iconSvg = key ? null : ownIcon
  }
</script>

{#snippet iconButton(key: string | null, label: string, taken = false)}
  {@const selected = key ? draft.icon === key : draft.iconSvg !== null}
  <button
    class="players-form-icon"
    class:is-selected={selected}
    type="button"
    disabled={taken || busy}
    aria-pressed={selected}
    aria-label={taken ? `${label}: занята` : label}
    title={taken ? `${label}: занята` : label}
    data-testid="players-icon"
    data-icon={key ?? 'own'}
    onclick={() => selectIcon(key)}
  >
    <ProfileIcon icon={key} svg={key ? null : ownIcon} />
  </button>
{/snippet}

<aside
  class="materials-pane materials-panel"
  aria-labelledby="players-form-title"
  data-testid="players-form"
  data-profile-id={id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <BlockTitle id="players-form-title">{isNew ? 'Новый игрок' : 'Профиль игрока'}</BlockTitle>
    <IconButton icon="close" label="Закрыть" data-testid="players-close" onclick={onclose} />
  </header>
  <form class="materials-scroll" id="players-form" onsubmit={submitForm}>
    {#if notice}
      <StatusMessage tone="info" icon="info" role="status" data-testid="players-form-notice">{notice}</StatusMessage>
    {/if}
    <div class="players-form-identity">
      <div class="players-form-tile" class:is-long={name.length > 8} data-testid="players-tile" aria-hidden="true">
        <ProfileIcon icon={draft.icon} svg={draft.iconSvg} />
        <span>{name || 'Имя'}</span>
      </div>
      <div class="players-form-fields">
        <label class="materials-field" bind:this={nameField}>
          <FieldLabel><span>Имя</span><span>до {MAX_NAME_LENGTH} символов</span></FieldLabel>
          <TextInput
            maxlength={MAX_NAME_LENGTH}
            placeholder="Как подписать на экране входа"
            autocomplete="off"
            disabled={busy}
            error={!!nameProblem}
            data-testid="players-name-input"
            bind:value={draft.name}
            oninput={() => (nameMissing = false)}
          />
        </label>
        {#if nameProblem}
          <StatusMessage tone="error" role="alert" data-testid="players-name-error">{nameProblem}</StatusMessage>
        {/if}
        <label class="materials-field">
          <FieldLabel><span>Место в списках</span></FieldLabel>
          <SelectField
            disabled={busy}
            data-testid="players-place"
            bind:value={() => after, (value) => (draft.after = value)}
          >
            <option value="">В начале</option>
            {#each others as other (other.id)}<option value={other.id}>После: {other.name}</option>{/each}
          </SelectField>
        </label>
      </div>
    </div>
    <div class="materials-field">
      <FieldLabel as="p"><span>Иконка</span><span>тусклые уже заняты</span></FieldLabel>
      <div class="players-form-icons" role="group" aria-label="Иконка игрока">
        {#each PLAYER_ICONS as key (key)}
          {@render iconButton(key, PROFILE_ICONS[key].label, takenIcons.includes(key))}
        {/each}
        {#if ownIcon}{@render iconButton(null, 'Своя иконка')}{/if}
        <div class="players-form-upload" class:has-own={!!ownIcon}>
          <ImageDropTile
            shape="row"
            format="svg"
            label={ownIcon ? 'Заменить' : 'Загрузить свою'}
            hint="SVG, до 10 КБ"
            testId="players-icon-upload"
            disabled={busy}
            onFiles={(files) => void loadIcon(files)}
            onRejected={(message) => (iconError = message)}
          />
        </div>
      </div>
      {#if ownIcon}<StatusMessage>Своя иконка показывается одним цветом, как остальные.</StatusMessage>{/if}
      {#if iconError}
        <StatusMessage tone="error" icon="alert" role="alert" data-testid="players-icon-error">
          {iconError}
        </StatusMessage>
      {/if}
    </div>
    <div class="materials-field">
      <FieldLabel as="label" for="players-password">
        <span>{isNew ? 'Пароль' : 'Новый пароль'}</span><span>не меньше {MIN_PASSWORD_LENGTH} символов</span>
      </FieldLabel>
      <div class="players-form-password">
        <TextInput
          id="players-password"
          placeholder={isNew ? 'Придумай или сгенерируй' : 'Оставь пустым, чтобы не менять'}
          autocomplete="off"
          spellcheck="false"
          disabled={busy}
          error={passwordShort}
          data-testid="players-password-input"
          bind:value={draft.password}
          oninput={() => (passwordShort = false)}
        />
        <SecondaryButton
          disabled={busy}
          data-testid="players-password-generate"
          onclick={() => {
            draft.password = generatePassword()
            passwordShort = false
          }}
        >
          Сгенерировать
        </SecondaryButton>
      </div>
      {#if passwordShort}
        <StatusMessage tone="error" role="alert" data-testid="players-password-error">{PASSWORD_SHORT}</StatusMessage>
      {/if}
      {#if !isNew}
        <StatusMessage>
          После смены игрок войдёт заново на всех устройствах. Запиши пароль: потом его уже не посмотреть.
        </StatusMessage>
      {/if}
    </div>
    {#if !isNew}
      <div class="players-section">
        <FieldLabel as="p">Убрать из игры</FieldLabel>
        <StatusMessage>Войти игрок не сможет. Все данные сохранятся, его можно вернуть.</StatusMessage>
        <ConfirmButton
          label="Убрать из игры"
          question="Точно убрать?"
          disabled={busy}
          data-testid="players-remove"
          onconfirm={() => void remove()}
        />
      </div>
    {/if}
  </form>
  <footer class="materials-foot">
    {#if error}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="players-form-error">{error}</StatusMessage>
    {/if}
    <div class="materials-foot-actions">
      <SecondaryButton
        data-testid="players-cancel"
        disabled={busy}
        onclick={() => {
          draft = { ...saved }
          onclose()
        }}
      >
        Отмена
      </SecondaryButton>
      <PrimaryButton type="submit" form="players-form" size="small" data-testid="players-save" disabled={busy}>
        <span>{isNew ? (saving ? 'Добавляем…' : 'Добавить') : saving ? 'Сохраняем…' : 'Сохранить'}</span>
      </PrimaryButton>
    </div>
  </footer>
</aside>

<style>
  .players-form-identity {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr);
    gap: 16px;
  }

  .players-form-fields {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* As on the login screen */
  .players-form-tile {
    width: 92px;
    height: 92px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 20px;
    border-radius: var(--radius-m);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    font: 500 13px/1 var(--font-mono);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    white-space: nowrap;

    :global(.icon) {
      width: 34px;
      height: 34px;
    }
  }

  .players-form-tile.is-long {
    font-size: 11px;
    letter-spacing: 0.06em;
  }

  .players-form-icons {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }

  .players-form-upload {
    grid-column: 1 / -1;
    display: grid;
  }

  .players-form-upload.has-own {
    grid-column: 2 / -1;
  }

  .players-form-icon {
    height: 56px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    :global(.profile-icon) {
      width: 28px;
      height: 28px;
    }
  }

  .players-form-icon:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .players-form-icon.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);
  }

  .players-form-icon:disabled:not(.is-selected) {
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
    color: color-mix(in srgb, var(--text-faint) 60%, transparent);
    cursor: default;
  }

  .players-form-password {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;

    :global(.text-input:not(:placeholder-shown)) {
      font: 500 15px/1 var(--font-mono);
      letter-spacing: 0.1em;
    }
  }

  :global(.players-section) {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }

  @media (hover: hover) {
    .players-form-icon:hover:not(:disabled, .is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

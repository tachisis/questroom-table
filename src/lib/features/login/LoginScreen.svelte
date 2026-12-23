<script lang="ts">
  // Login screen. States and transitions: docs/login.md
  import { tick } from 'svelte'
  import { auth, completeSignInTransition } from '../../stores/auth.svelte.ts'
  import { toAppError, type AppErrorKind } from '../../supabase/errors.ts'
  import type { Profile, ProfileId } from '../../repositories/profiles.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { isWindowTooSmall, MIN_H, MIN_W } from '../../viewport/viewport.svelte.ts'
  import OuterLayout from '../../layout/OuterLayout.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import ProfileIcon from '../../ui/ProfileIcon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'

  // Shown until the first list arrives: one row of players
  const EMPTY_TILE_COUNT = 4
  // More players than one row holds make the tiles lower: the panel must fit into 1280 × 720
  const ROW_LENGTH = 4

  // idle (1–3) | loading (4) | error (5) | server (7) | ok (success, then the section)
  let phase = $state('loading')
  let selected: ProfileId | null = $state(null)
  let password = $state('')
  let checking = $state(true) // loading is the profile list, not the password check
  let rateLimited = $state(false)
  let removedFromGame = $state(false) // the chosen player, while the password was being typed
  let broken = $state(false) // server answered with an error: retrying won't help, unlike no connection
  let show = $state(false)
  let leaving = $state(false)
  let input: HTMLInputElement | undefined = $state()

  const crowded = $derived(profiles.players.length > ROW_LENGTH)
  const locked = $derived(['loading', 'ok', 'server'].includes(phase))
  // A small screen has only the player's view (docs/smartphone.md)
  const masterBlocked = $derived(isWindowTooSmall() && selected === 'master')
  const bad = $derived(phase === 'error' || phase === 'server')
  const message = $derived.by(() => {
    if (phase === 'error')
      return {
        tone: 'error' as const,
        text: rateLimited
          ? 'Слишком много попыток входа. Подожди пару минут и попробуй снова.'
          : 'Неверный пароль. Проверь раскладку и Caps Lock.',
      }
    if (phase === 'server')
      return {
        tone: 'error' as const,
        text: broken
          ? 'Сервер ответил ошибкой — дело не в интернете. Сообщи мастеру.'
          : 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.',
      }
    if (phase === 'loading') return { text: checking ? 'Подключаемся к серверу…' : 'Проверяем пароль…' }
    if (phase === 'ok') return { tone: 'info' as const, icon: 'check' as const, text: 'Доступ открыт. Загружаем стол…' }
    if (masterBlocked)
      return {
        tone: 'info' as const,
        icon: 'screen' as const,
        text: `Мастеру нужно окно от ${MIN_W} × ${MIN_H} px: компьютер или большой планшет.`,
      }
    if (!selected && removedFromGame)
      return { tone: 'error' as const, text: 'Этого игрока больше нет в игре. Если это ошибка, напиши мастеру.' }
    if (!selected) return { text: 'Выбери профиль, затем введи пароль.' }
    return { text: '' }
  })

  $effect(() => {
    void loadProfiles()
  })

  async function loadProfiles() {
    phase = 'loading'
    checking = true
    selected = null
    password = ''
    try {
      await auth.loadProfiles()
      phase = 'idle'
    } catch (e) {
      console.error(e)
      showServerError(isServerBroken(toAppError(e).kind))
    }
  }

  // The server answered with an error: tell the master. No connection or an unexpected failure: retry may help.
  const isServerBroken = (kind: AppErrorKind) => kind !== 'network' && kind !== 'unknown'

  function showServerError(isBroken = false) {
    broken = isBroken
    selected = null
    password = ''
    phase = 'server'
  }

  async function submitPassword(e: SubmitEvent) {
    e.preventDefault()
    if (masterBlocked) return
    if (phase === 'server') return loadProfiles()
    if (!selected || !password || locked) return

    phase = 'loading'
    checking = false
    try {
      await auth.signIn(selected, password)
      phase = 'ok'
      return
    } catch (error) {
      const { kind } = toAppError(error)
      if (kind === 'not-found') {
        removedFromGame = true
        selected = null
        password = ''
        phase = 'idle'
        return
      }
      if (kind !== 'invalid-credentials' && kind !== 'rate-limit') {
        console.error(error)
        return showServerError(isServerBroken(kind))
      }
      rateLimited = kind === 'rate-limit'
    }

    phase = 'error'
    await tick()
    input?.focus()
    input?.select()
  }

  async function selectProfile(id: ProfileId) {
    if (locked) return
    removedFromGame = false
    selected = id
    password = ''
    phase = 'idle'
    await tick()
    input?.focus()
  }

  $effect(() => {
    if (phase === 'ok' && auth.status === 'signed-out') void loadProfiles()
  })

  // Success: short pause on «Доступ открыт», glitch flash, then the addressed section.
  $effect(() => {
    if (phase !== 'ok' || masterBlocked) return
    const flash = setTimeout(() => (leaving = true), 900)
    const enter = setTimeout(completeSignInTransition, 1500)
    return () => {
      clearTimeout(flash)
      clearTimeout(enter)
      leaving = false
    }
  })
</script>

{#snippet profileTile(p: Profile, cls = '')}
  <button
    class="profile-tile {cls}"
    class:is-selected={selected === p.id}
    class:is-crowded={crowded}
    class:is-long={crowded && p.name.length > 8}
    type="button"
    data-testid="profile-tile"
    data-profile-id={p.id}
    disabled={locked}
    aria-pressed={selected === p.id}
    onclick={() => selectProfile(p.id)}
  >
    <span class="iridescent-border" aria-hidden="true"></span>
    <ProfileIcon icon={p.icon} svg={p.iconSvg} />
    <span>{p.name}</span>
  </button>
{/snippet}

{#snippet emptyTile(cls = '')}
  <span class="profile-tile is-empty {cls}" data-testid="profile-tile-empty" aria-hidden="true"></span>
{/snippet}

<OuterLayout {leaving}>
  <DialogPanel as="form" err={bad} compact={crowded} aria-labelledby="title" onsubmit={submitPassword}>
    <input
      class="login-username"
      type="text"
      name="username"
      autocomplete="username"
      value={selected ? auth.emailFor(selected) : ''}
      tabindex="-1"
      aria-hidden="true"
    />
    <h2 id="title" class="dialog-title">Выбери свой профиль</h2>

    <div class="profile-tiles" role="group" aria-label="Игроки">
      {#each profiles.players as p (p.id)}{@render profileTile(p)}{/each}
      {#if !profiles.participants.length}
        {#each { length: EMPTY_TILE_COUNT }}{@render emptyTile()}{/each}
      {/if}
    </div>
    {#if profiles.master}
      {@render profileTile(profiles.master, 'is-master')}
    {:else if !profiles.participants.length}
      {@render emptyTile('is-master')}
    {/if}

    {#if selected && !masterBlocked}
      <div class="password-field">
        <div class="password-label">
          <label for="pwd">Пароль</label>
          <span>профиль: <b>{profiles.nameOf(selected)}</b></span>
        </div>
        <div class="password-input" class:is-error={phase === 'error'} class:is-disabled={locked}>
          <input
            id="pwd"
            data-testid="password-input"
            bind:this={input}
            bind:value={password}
            type={show ? 'text' : 'password'}
            autocomplete="current-password"
            placeholder="Введи пароль"
            disabled={locked}
            aria-invalid={phase === 'error'}
            aria-describedby="msg"
            oninput={() => phase === 'error' && (phase = 'idle')}
          />
          <button
            class="password-toggle"
            type="button"
            onclick={() => (show = !show)}
            disabled={locked}
            aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>
              {#if show}<path d="M4 4l16 16"></path>{/if}
            </svg>
          </button>
        </div>
      </div>
    {/if}

    <div class="login-message">
      <StatusMessage
        id="msg"
        aria-live="polite"
        tone={message.tone ?? 'hint'}
        icon={message.tone === 'error' ? 'alert' : message.icon}
      >
        {message.text}
      </StatusMessage>
    </div>

    <PrimaryButton
      size="large"
      type="submit"
      data-testid="login-submit"
      loading={phase === 'loading'}
      ok={phase === 'ok'}
      disabled={phase !== 'server' && (!selected || !password || locked || masterBlocked)}
    >
      {#if phase === 'ok'}
        <Icon name="check" /><span>Доступ открыт</span>
      {:else if phase === 'server'}
        <span>Повторить</span><Icon name="retry" />
      {:else}
        <span>Войти</span><Icon name="arrow-right" />
      {/if}
    </PrimaryButton>
  </DialogPanel>
</OuterLayout>

<style>
  .login-username {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* profile tiles */
  .profile-tiles {
    /* four tiles in a row; an incomplete row is centered */
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    width: 100%;
    max-width: 404px;
    gap: 12px;
  }

  .profile-tile {
    position: relative;
    width: 92px;
    height: 92px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1 var(--font-mono);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    transition:
      box-shadow 0.25s,
      transform 0.25s,
      color 0.25s,
      background 0.25s;

    :global(.icon),
    :global(.profile-icon) {
      width: 34px;
      height: 34px;
      transition: filter 0.25s;
    }

    .iridescent-border {
      opacity: 0;
      transition: opacity 0.3s;
    }
  }

  .profile-tile:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 4px;
  }

  .profile-tile.is-master {
    width: 196px;
    height: 84px;
    background: var(--surface-tile-master);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red-mid) 40%, transparent);
    color: var(--text-master);

    .iridescent-border {
      background: conic-gradient(from var(--angle), var(--iridescent-master));
    }
  }

  /* five to eight players */
  .profile-tile.is-crowded {
    height: 76px;
    gap: 8px;

    :global(.icon),
    :global(.profile-icon) {
      width: 28px;
      height: 28px;
    }
  }

  .profile-tile.is-crowded.is-master {
    height: 52px;
    flex-direction: row;
    gap: 12px;
  }

  .profile-tile.is-long {
    font-size: 11px;
    letter-spacing: 0.06em;
  }

  /* selected */
  .profile-tile.is-selected {
    color: var(--text-strong);
    transform: none;
    background: var(--surface-selected);
    animation: tile-selected-pulse 2.4s ease-in-out infinite;

    .iridescent-border {
      opacity: 1;
      background: conic-gradient(from var(--angle), var(--iridescent-red));
      animation-duration: 4s;
    }

    :global(.icon),
    :global(.profile-icon) {
      filter: drop-shadow(0 0 6px var(--red));
    }
  }

  @keyframes tile-selected-pulse {
    0%,
    100% {
      box-shadow:
        0 0 12px color-mix(in srgb, var(--red-glow) 50%, transparent),
        0 0 26px color-mix(in srgb, var(--red-deep) 35%, transparent),
        inset 0 0 16px color-mix(in srgb, var(--red-deep) 35%, transparent);
    }

    50% {
      box-shadow:
        0 0 18px color-mix(in srgb, var(--red-glow) 70%, transparent),
        0 0 40px color-mix(in srgb, var(--red-deep) 55%, transparent),
        inset 0 0 22px color-mix(in srgb, var(--red-deep) 50%, transparent);
    }
  }

  /* disabled */
  .profile-tile.is-empty,
  .profile-tile:disabled:not(.is-selected) {
    opacity: 0.45;
    cursor: default;
    transform: none;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 15%, transparent);
  }

  .profile-tile:disabled {
    .iridescent-border {
      opacity: 0;
    }
  }

  .profile-tile.is-selected:disabled {
    cursor: default;
    animation: none;
    box-shadow:
      0 0 12px color-mix(in srgb, var(--red-glow) 40%, transparent),
      inset 0 0 14px color-mix(in srgb, var(--red-deep) 35%, transparent);

    .iridescent-border {
      opacity: 1;
    }
  }

  /* password field */
  .password-field {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .password-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--text-muted);

    b {
      font-weight: 500;
      color: var(--cyan-text);
    }
  }

  .password-input {
    position: relative;
    display: flex;
    align-items: center;
    height: 48px;
    border-radius: var(--radius-s);
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    transition:
      box-shadow 0.2s,
      opacity 0.2s;

    input {
      flex: 1;
      min-width: 0;
      height: 100%;
      padding: 0 4px 0 14px;
      border: 0;
      background: transparent;
      outline: none;
      color: var(--text);
      font: 500 16px/1 var(--font-mono);
      letter-spacing: 0.24em;
    }

    input::placeholder {
      color: var(--text-faint);
      font: 400 13px/1 var(--font-mono);
      letter-spacing: 0.06em;
    }
  }

  .password-input:focus-within {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 0 3px color-mix(in srgb, var(--cyan) 15%, transparent);
  }

  .password-input.is-error {
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 0 3px color-mix(in srgb, var(--red) 16%, transparent);
    animation: shake 0.4s;
  }

  .password-input.is-disabled {
    opacity: 0.5;
  }

  @keyframes shake {
    25% {
      transform: translateX(-6px);
    }

    50% {
      transform: translateX(5px);
    }

    75% {
      transform: translateX(-3px);
    }
  }

  .password-toggle {
    flex: none;
    width: 44px;
    height: 44px;
    margin-right: 2px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }

  .password-toggle:focus-visible {
    color: var(--text);
    outline: none;
    background: color-mix(in srgb, var(--text-strong) 5%, transparent);
  }

  .password-toggle:disabled {
    cursor: default;
    opacity: 0.6;
  }

  /* message line */
  .login-message {
    width: 100%;
    min-height: 20px;
    margin: -4px 0 -2px;
  }

  /* hover comes last: each rule below keeps the disabled, master and selected states as they were */
  @media (hover: hover) {
    .profile-tile:hover:not(.is-empty) {
      transform: translateY(-2px);
      box-shadow: 0 0 18px color-mix(in srgb, var(--cyan) 25%, transparent);
    }

    /* the master tile keeps its own text color on hover */
    .profile-tile:not(.is-master):hover {
      color: var(--text-strong);
    }

    .profile-tile:hover:not(:disabled) {
      .iridescent-border {
        opacity: 1;
      }
    }

    .profile-tile.is-master:hover:not(:disabled) {
      box-shadow: 0 0 18px color-mix(in srgb, var(--red) 25%, transparent);
    }

    .profile-tile.is-selected:hover {
      transform: none;
    }

    .password-toggle:hover {
      color: var(--text);
      outline: none;
      background: color-mix(in srgb, var(--text-strong) 5%, transparent);
    }
  }
</style>

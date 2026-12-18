<script lang="ts">
  // Login screen. States and transitions: docs/login.md
  import { tick } from 'svelte'
  import { supabase } from '../../supabase/client.ts'
  import { toAppError, type AppErrorKind } from '../../supabase/errors.ts'
  import { listProfileEmails } from '../../repositories/profiles.ts'
  import { PLAYERS, MASTER, NAMES, type Profile } from '../../auth/profiles.ts'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import OuterLayout from '../../layout/OuterLayout.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'

  let { onenter }: { onenter: () => void } = $props()

  // idle (1–3) | loading (4) | error (5) | restore (6) | server (7) | ok (success, then the table)
  let phase = $state('loading')
  let selected: string | null = $state(null)
  let password = $state('')
  let restored = $state(false) // entering by a saved session
  let checking = $state(true) // loading is the server check, not the password check
  let rateLimited = $state(false)
  let broken = $state(false) // server answered with an error: retrying won't help, unlike no connection
  let show = $state(false)
  let leaving = $state(false)
  let input: HTMLInputElement | undefined = $state()
  let emails: Record<string, string> = {} // profile id → Supabase login, from the `profiles` table

  const locked = $derived(['loading', 'restore', 'ok', 'server'].includes(phase))
  const bad = $derived(phase === 'error' || phase === 'server')
  const message = $derived.by(() => {
    if (phase === 'error')
      return {
        cls: 'is-error',
        alert: true,
        text: rateLimited
          ? 'Слишком много попыток входа. Подожди пару минут и попробуй снова.'
          : 'Неверный пароль. Проверь раскладку и Caps Lock.',
      }
    if (phase === 'server')
      return {
        cls: 'is-error',
        alert: true,
        text: broken
          ? 'Сервер ответил ошибкой — дело не в интернете. Сообщи мастеру.'
          : 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.',
      }
    if (phase === 'loading') return { text: checking ? 'Подключаемся к серверу…' : 'Проверяем пароль…' }
    if (phase === 'restore') return { cls: 'is-info', text: 'Сессия сохранена — возвращаем тебя за стол без пароля…' }
    if (phase === 'ok') return { cls: 'is-info', check: true, text: 'Доступ открыт. Загружаем стол…' }
    if (!selected) return { text: 'Выбери профиль, затем введи пароль.' }
    return { text: '' }
  })

  connectAndRestoreSession()

  // Site load and «Повторить»: load profiles (doubles as the network check), then the saved session.
  async function connectAndRestoreSession() {
    phase = 'loading'
    checking = true
    selected = null
    password = ''
    restored = false
    try {
      emails = await listProfileEmails(supabase)

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()
      if (sessionError && toAppError(sessionError).kind === 'network') throw sessionError
      if (!session) return (phase = 'idle')

      selected = Object.keys(emails).find((id) => emails[id] === session.user.email?.toLowerCase()) ?? null
      if (!selected) {
        // a session for a user that is not one of the five profiles
        await supabase.auth.signOut({ scope: 'local' })
        return (phase = 'idle')
      }
      restored = true
      phase = 'restore'
      // getSession trusts local storage; getUser asks the server whether the session still holds
      const { error: userError } = await supabase.auth.getUser()
      if (userError) {
        if (toAppError(userError).kind === 'network') throw userError
        await supabase.auth.signOut({ scope: 'local' })
        selected = null
        restored = false
        return (phase = 'idle')
      }
      phase = 'ok'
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
    restored = false
    phase = 'server'
  }

  async function submitPassword(e: SubmitEvent) {
    e.preventDefault()
    if (isWindowTooSmall()) return
    if (phase === 'server') return connectAndRestoreSession()
    if (!selected || !password || locked) return

    phase = 'loading'
    checking = false
    if (!emails[selected]) return showServerError(true) // profile has no row in `profiles`
    const { error } = await supabase.auth.signInWithPassword({ email: emails[selected], password })
    if (!error) return (phase = 'ok')
    const { kind } = toAppError(error)
    if (kind !== 'invalid-credentials' && kind !== 'rate-limit') {
      console.error(error)
      return showServerError(isServerBroken(kind))
    }
    rateLimited = kind === 'rate-limit'

    phase = 'error'
    await tick()
    input?.focus()
    input?.select()
  }

  async function selectProfile(id: string) {
    if (locked) return
    selected = id
    password = ''
    phase = 'idle'
    await tick()
    input?.focus()
  }

  // Signed out elsewhere (another tab) while the success pause runs: don't enter the table, start over
  $effect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && phase === 'ok') connectAndRestoreSession()
    })
    return () => data.subscription.unsubscribe()
  })

  // Success: short pause on «Доступ открыт», glitch flash, then the table. A small window holds it back.
  $effect(() => {
    if (phase !== 'ok' || isWindowTooSmall()) return
    const flash = setTimeout(() => (leaving = true), 900)
    const enter = setTimeout(onenter, 1500)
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
    type="button"
    disabled={locked}
    aria-pressed={selected === p.id}
    onclick={() => selectProfile(p.id)}
  >
    <span class="iridescent-border" aria-hidden="true"></span>
    <svg viewBox={p.viewBox} fill-rule={p.fillRule} aria-hidden="true">
      {#each p.paths as d}<path {d}></path>{/each}
    </svg>
    <span>{p.name}</span>
  </button>
{/snippet}

<OuterLayout {leaving}>
  <DialogPanel as="form" err={bad} aria-labelledby="title" onsubmit={submitPassword}>
    {#if restored}
      <h2 id="title" class="dialog-title is-info">С возвращением</h2>
    {:else}
      <h2 id="title" class="dialog-title">Выбери свой профиль</h2>
    {/if}

    <div class="profile-tiles" role="group" aria-label="Игроки">
      {#each PLAYERS as p (p.id)}{@render profileTile(p)}{/each}
    </div>
    {@render profileTile(MASTER, 'is-master')}

    {#if selected && !restored}
      <div class="password-field">
        <div class="password-label">
          <label for="pwd">Пароль</label>
          <span>профиль: <b>{NAMES[selected]}</b></span>
        </div>
        <div class="password-input" class:is-error={phase === 'error'} class:is-disabled={locked}>
          <input
            id="pwd"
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

    <p id="msg" class="status-message {message.cls ?? ''}" aria-live="polite">
      {#if message.alert}<svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9"></circle><path d="M12 7.5V13M12 16.5h.01"></path>
        </svg>{/if}
      {#if message.check}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>{/if}
      {#if message.text}<span>{message.text}</span>{/if}
    </p>

    <PrimaryButton
      size="large"
      type="submit"
      loading={phase === 'loading' || phase === 'restore'}
      ok={phase === 'ok'}
      disabled={phase !== 'server' && (!selected || !password || locked)}
    >
      {#if phase === 'loading' || phase === 'restore'}
        <span class="spinner" aria-hidden="true"></span><span class="loading-dots">
          Подключение<i>.</i><i>.</i><i>.</i>
        </span>
      {:else if phase === 'ok'}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg><span>
          Доступ открыт
        </span>
      {:else if phase === 'server'}
        <span>Повторить</span><svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"></path>
        </svg>
      {:else}
        <span>Войти</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>
      {/if}
    </PrimaryButton>
  </DialogPanel>
</OuterLayout>

<style>
  /* profile tiles */
  .profile-tiles {
    display: grid;
    grid-template-columns: repeat(4, 92px);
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

    svg {
      width: 34px;
      height: 34px;
      fill: currentColor;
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

    svg {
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
    background: #ffffff0d;
  }

  .password-toggle:disabled {
    cursor: default;
    opacity: 0.6;
  }

  /* message line */
  .status-message {
    width: 100%;
    min-height: 20px;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: -4px 0 -2px;
    font: 400 13px/1.45 var(--font-text);
    color: var(--text-muted);

    svg {
      flex: none;
      width: 16px;
      height: 16px;
      margin-top: 1px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  }

  .status-message.is-error {
    color: var(--red-text);
  }

  .status-message.is-info {
    color: var(--cyan-text);
  }

  /* button content while loading */
  .spinner {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid #ffffff40;
    border-top-color: #fff;
    animation: spinner-rotate 0.8s linear infinite;
  }

  @keyframes spinner-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  .loading-dots {
    i {
      font-style: normal;
      animation: loading-dot 1.2s steps(1) infinite;
    }

    i:nth-child(2) {
      animation-delay: 0.2s;
    }

    i:nth-child(3) {
      animation-delay: 0.4s;
    }
  }

  @keyframes loading-dot {
    0%,
    100% {
      opacity: 0.2;
    }

    50% {
      opacity: 1;
    }
  }

  /* hover comes last: each rule below keeps the disabled, master and selected states as they were */
  @media (hover: hover) {
    .profile-tile:hover {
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
      background: #ffffff0d;
    }
  }
</style>

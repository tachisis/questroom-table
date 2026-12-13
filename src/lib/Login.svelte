<script>
  // Login screen. States and transitions: docs/LOGIN.md
  import { tick } from 'svelte'
  import { isAuthRetryableFetchError } from '@supabase/supabase-js'
  import { supabase } from './supabase.js'
  import { PLAYERS, MASTER, NAMES } from './profiles.js'
  import { isSmall } from './viewport.svelte.js'
  import Shell from './Shell.svelte'

  let { onenter } = $props()

  // idle (1–3) | loading (4) | error (5) | restore (6) | server (7) | ok (success, then the table)
  let phase = $state('loading')
  let selected = $state(null)
  let password = $state('')
  let restored = $state(false) // entering by a saved session
  let checking = $state(true) // loading is the server check, not the password check
  let rateLimited = $state(false)
  let broken = $state(false) // server answered with an error: retrying won't help, unlike no connection
  let show = $state(false)
  let leaving = $state(false)
  let input = $state()
  let emails = {} // profile id → Supabase login, from the `profiles` table

  const locked = $derived(['loading', 'restore', 'ok', 'server'].includes(phase))
  const bad = $derived(phase === 'error' || phase === 'server')
  const message = $derived.by(() => {
    if (phase === 'error')
      return {
        cls: 'err',
        alert: true,
        text: rateLimited
          ? 'Слишком много попыток входа. Подожди пару минут и попробуй снова.'
          : 'Неверный пароль. Проверь раскладку и Caps Lock.',
      }
    if (phase === 'server')
      return {
        cls: 'err',
        alert: true,
        text: broken
          ? 'Сервер ответил ошибкой — дело не в интернете. Сообщи мастеру.'
          : 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.',
      }
    if (phase === 'loading') return { text: checking ? 'Подключаемся к серверу…' : 'Проверяем пароль…' }
    if (phase === 'restore') return { cls: 'info', text: 'Сессия сохранена — возвращаем тебя за стол без пароля…' }
    if (phase === 'ok') return { cls: 'info', check: true, text: 'Доступ открыт. Загружаем стол…' }
    if (!selected) return { text: 'Выбери профиль, затем введи пароль.' }
    return { text: '' }
  })

  boot()

  // Site load and «Повторить»: load profiles (doubles as the network check), then the saved session.
  async function boot() {
    phase = 'loading'
    checking = true
    selected = null
    password = ''
    restored = false
    try {
      const { data, error, status } = await supabase.from('profiles').select('id, email')
      if (error) {
        console.error(error)
        return toServerError(status > 0) // status 0 = the request never reached the server
      }
      emails = Object.fromEntries(data.map((p) => [p.id, p.email.toLowerCase()]))

      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError && isAuthRetryableFetchError(sessionError)) throw sessionError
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
        if (isAuthRetryableFetchError(userError)) throw userError
        await supabase.auth.signOut({ scope: 'local' })
        selected = null
        restored = false
        return (phase = 'idle')
      }
      phase = 'ok'
    } catch (e) {
      console.error(e)
      toServerError()
    }
  }

  function toServerError(isBroken = false) {
    broken = isBroken
    selected = null
    password = ''
    restored = false
    phase = 'server'
  }

  async function submit(e) {
    e.preventDefault()
    if (isSmall()) return
    if (phase === 'server') return boot()
    if (!selected || !password || locked) return

    phase = 'loading'
    checking = false
    if (!emails[selected]) return toServerError(true) // profile has no row in `profiles`
    const { error } = await supabase.auth.signInWithPassword({ email: emails[selected], password })
    if (!error) return (phase = 'ok')
    if (isAuthRetryableFetchError(error)) return toServerError()
    rateLimited = error.status === 429
    if (!rateLimited && error.code !== 'invalid_credentials') {
      console.error(error)
      return toServerError(error.status < 500) // 5xx: server is down, same as no connection
    }

    phase = 'error'
    await tick()
    input?.focus()
    input?.select()
  }

  async function choose(id) {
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
      if (event === 'SIGNED_OUT' && phase === 'ok') boot()
    })
    return () => data.subscription.unsubscribe()
  })

  // Success: short pause on «Доступ открыт», glitch flash, then the table. A small window holds it back.
  $effect(() => {
    if (phase !== 'ok' || isSmall()) return
    const flash = setTimeout(() => (leaving = true), 900)
    const enter = setTimeout(onenter, 1500)
    return () => {
      clearTimeout(flash)
      clearTimeout(enter)
      leaving = false
    }
  })
</script>

{#snippet tile(p, cls = '')}
  <button
    class="tile {cls}"
    class:is-sel={selected === p.id}
    type="button"
    disabled={locked}
    aria-pressed={selected === p.id}
    onclick={() => choose(p.id)}
  >
    <span class="irid" aria-hidden="true"></span>
    <svg viewBox={p.viewBox} fill-rule={p.fillRule} aria-hidden="true">
      {#each p.paths as d}<path {d}></path>{/each}
    </svg>
    <span>{p.name}</span>
  </button>
{/snippet}

<Shell {leaving}>
  <form class="panel" class:is-err={bad} aria-labelledby="title" onsubmit={submit}>
    <span class="irid" class:red={bad} aria-hidden="true"></span>

    {#if restored}
      <h2 id="title" class="title alert">С возвращением</h2>
    {:else}
      <h2 id="title" class="title">Выбери свой профиль</h2>
    {/if}

    <div class="tiles" role="group" aria-label="Игроки">
      {#each PLAYERS as p (p.id)}{@render tile(p)}{/each}
    </div>
    {@render tile(MASTER, 'master')}

    {#if selected && !restored}
      <div class="field">
        <div class="label">
          <label for="pwd">Пароль</label>
          <span>профиль: <b>{NAMES[selected]}</b></span>
        </div>
        <div class="input" class:is-err={phase === 'error'} class:is-off={locked}>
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
          <button class="eye" type="button" onclick={() => (show = !show)} disabled={locked} aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>
              {#if show}<path d="M4 4l16 16"></path>{/if}
            </svg>
          </button>
        </div>
      </div>
    {/if}

    <p id="msg" class="msg {message.cls ?? ''}" aria-live="polite">
      {#if message.alert}<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7.5V13M12 16.5h.01"></path></svg>{/if}
      {#if message.check}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>{/if}
      {#if message.text}<span>{message.text}</span>{/if}
    </p>

    <button
      class="btn"
      class:is-load={phase === 'loading' || phase === 'restore'}
      class:is-ok={phase === 'ok'}
      type="submit"
      disabled={phase !== 'server' && (!selected || !password || locked)}
    >
      <span class="irid red" aria-hidden="true"></span>
      {#if phase === 'loading' || phase === 'restore'}
        <span class="spin" aria-hidden="true"></span><span class="dots">Подключение<i>.</i><i>.</i><i>.</i></span>
      {:else if phase === 'ok'}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg><span>Доступ открыт</span>
      {:else if phase === 'server'}
        <span>Повторить</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"></path></svg>
      {:else}
        <span>Войти</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>
      {/if}
    </button>
  </form>
</Shell>

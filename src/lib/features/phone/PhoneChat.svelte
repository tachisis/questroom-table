<script lang="ts">
  // A conversation: header with the status, the feed and the input. The store reads, sends and marks as read.
  import { onDestroy, tick } from 'svelte'
  import { isLaterMessage, type PhoneMessage } from '../../repositories/phone.ts'
  import { phone, type PendingPhoneMessage } from '../../stores/phone.svelte.ts'
  import { presence } from '../../stores/presence.svelte.ts'
  import CountBadge from '../../ui/CountBadge.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import MessageBubble from './MessageBubble.svelte'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import PhoneContactForm from './PhoneContactForm.svelte'
  import { conversationTitle, formatDay, partyName } from './phone-format.ts'

  const NEAR_BOTTOM_PX = 40
  const NEAR_TOP_PX = 80
  const CONFIRM_MS = 4000

  let { assets }: { assets: TableAssetUrls } = $props()

  let feed = $state<HTMLElement>()
  let input = $state<HTMLTextAreaElement>()
  let confirmingId = $state('')
  let confirmTimer: ReturnType<typeof setTimeout> | undefined
  // Incoming messages that arrived below while the reader was higher up
  let newBelowIds = $state<string[]>([])
  // Messages after this one slide in; those that were there on opening do not.
  // null: the conversation was empty; undefined: not read yet
  let openedWithLast = $state<PhoneMessage | null>()
  let atBottom = true
  let shownIds = ''
  let shownLastId = ''
  let shownSavedIds = new Set<string>()

  const chat = $derived(phone.chat)
  const peer = $derived(chat?.peerInfo ?? null)
  const self = $derived(chat?.data?.self ?? chat?.selfInfo ?? null)
  let namingContact = $state(false)
  const locked = $derived(chat?.data?.locked ?? (phone.isViewing ? 'view' : null))
  const canDelete = $derived(phone.profileId === 'master' && !phone.isViewing)
  const items = $derived<(PhoneMessage | PendingPhoneMessage)[]>([
    ...(chat?.data?.messages ?? []),
    ...phone.pendingMessages,
  ])
  // The master may delete a new message before it is seen
  const hasNewBelow = $derived(items.some((message) => newBelowIds.includes(message.id)))
  const title = $derived(
    peer ? (phone.owner === 'master' && self ? conversationTitle(self, peer) : partyName(peer)) : '',
  )
  const online = $derived(peer?.kind === 'player' && presence.online.some((id) => peer.key === `player:${id}`))
  const status = $derived.by(() => {
    if (!peer) return ''
    if (peer.kind === 'player') return online ? 'в сети' : 'не в сети'
    if (peer.kind === 'unknown') return `номер …${peer.number}`
    return 'был(а) недавно'
  })
  // A player names an unknown number. Not one that can no longer be written to: the server refuses it
  const canNameContact = $derived(peer?.kind === 'unknown' && !!chat?.data && !locked)
  const lockText = $derived(
    locked === 'view'
      ? 'Телефон игрока открыт только для просмотра'
      : locked === 'not-in-book'
        ? 'Этого номера нет в твоей телефонной книжке'
        : 'Ответить этому отправителю нельзя',
  )

  // Where the feed stood before the new list is drawn
  $effect.pre(() => {
    const ids = items.map((message) => message.id).join()
    const last = items.at(-1)
    if (!chat?.data) return
    const saved = chat.data.messages
    const opening = openedWithLast === undefined
    if (opening) openedWithLast = saved.at(-1) ?? null
    // Only what follows the messages already shown: older pages come before them, and a deletion adds nothing
    const lastKnown = saved.findLastIndex((message) => shownSavedIds.has(message.id))
    const arrivedIds =
      lastKnown < 0 ? [] : saved.slice(lastKnown + 1).flatMap((message) => (message.outgoing ? [] : [message.id]))
    shownSavedIds = new Set(saved.map((message) => message.id))
    if (ids === shownIds) return
    const lastChanged = (last?.id ?? '') !== shownLastId
    const stick = opening || atBottom || (lastChanged && last && 'status' in last)
    // The first message in sight that survives keeps its place: older ones may load and any may be deleted above it
    const top = feed?.scrollTop ?? 0
    const inSight = [...(feed?.querySelectorAll<HTMLElement>('.message-bubble') ?? [])]
      .filter((element) => element.offsetTop + element.offsetHeight > top)
      .map((element) => ({ element, offset: element.offsetTop }))
    shownIds = ids
    shownLastId = last?.id ?? ''
    void tick().then(() => {
      if (!feed) return
      if (stick) {
        scrollToEnd()
      } else {
        const anchor = inSight.find(({ element }) => element.isConnected)
        if (anchor) feed.scrollTop = top + anchor.element.offsetTop - anchor.offset
        if (arrivedIds.length) newBelowIds = [...newBelowIds, ...arrivedIds]
      }
      // Too few messages left to scroll, for example after a deletion
      if (feed.scrollHeight <= feed.clientHeight) phone.loadOlder()
    })
  })

  // «Повторить» under a failed message appears later than the message: keep it above the edge
  $effect(() => {
    if (phone.pendingMessages.some((message) => message.status === 'failed') && atBottom) scrollToEnd()
  })

  // The input appears once the conversation is read; without it the keyboard scrolls the feed.
  // Only then: every later re-read must leave the focus where it is
  const loaded = $derived(!!chat?.data)
  $effect(() => {
    if (!loaded) return
    if (input) input.focus({ preventScroll: true })
    else feed?.focus({ preventScroll: true })
  })

  // The field grows with its text up to max-height, then scrolls inside
  $effect(() => {
    void phone.draft
    if (!input || !feed) return
    const top = feed.scrollTop
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`
    if (atBottom) scrollToEnd()
    else feed.scrollTop = top
  })

  onDestroy(() => clearTimeout(confirmTimer))

  function scrollToEnd() {
    if (!feed) return
    feed.scrollTop = feed.scrollHeight
    atBottom = true
    newBelowIds = []
  }

  function watchScroll() {
    if (!feed) return
    atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < NEAR_BOTTOM_PX
    if (atBottom) newBelowIds = []
    if (feed.scrollTop < NEAR_TOP_PX) phone.loadOlder()
  }

  function closeContactForm() {
    namingContact = false
    void tick().then(() => (input ?? feed)?.focus({ preventScroll: true }))
  }

  function send() {
    phone.sendDraft()
    input?.focus({ preventScroll: true })
  }

  // Shift+Enter is left to the browser: it breaks the line
  function sendOnEnter(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    send()
  }

  function pressDelete(id: string) {
    clearTimeout(confirmTimer)
    if (confirmingId === id) {
      confirmingId = ''
      void phone.deleteMessage(id)
      return
    }
    confirmingId = id
    confirmTimer = setTimeout(() => (confirmingId = ''), CONFIRM_MS)
    // The question under the last message must not hide below the edge
    if (atBottom) void tick().then(scrollToEnd)
  }
</script>

{#if chat && peer}
  <header class="phone-header has-back">
    <button
      type="button"
      class="phone-back"
      aria-label={phone.otherUnreadCount
        ? `Назад к перепискам, непрочитанных в других переписках: ${phone.otherUnreadCount}`
        : 'Назад к перепискам'}
      data-testid="phone-back"
      onclick={() => phone.showScreen('messages')}
    >
      <Icon name="left" />
      <CountBadge count={phone.otherUnreadCount} data-testid="phone-back-count" />
    </button>
    <PhoneAvatar party={peer} {assets} />
    <div class="phone-header-text">
      <h2
        class="phone-name"
        class:is-pair={phone.owner === 'master' || !!peer.real_name}
        data-testid="phone-chat-title"
      >
        {title}
      </h2>
      <span class="phone-chat-status" class:is-online={online} data-testid="phone-chat-status">{status}</span>
    </div>
    {#if canNameContact && peer.name && !namingContact}
      <IconButton
        icon="pencil"
        label="Изменить контакт"
        data-testid="phone-contact-edit"
        onclick={() => (namingContact = true)}
      />
    {/if}
  </header>
  {#if canNameContact && namingContact}
    <PhoneContactForm party={peer} onclose={closeContactForm} />
  {:else if canNameContact && !peer.name}
    <div class="phone-contact-offer">
      <SecondaryButton wide data-testid="phone-contact-save-open" onclick={() => (namingContact = true)}>
        <Icon name="plus" />Добавить в контакты
      </SecondaryButton>
    </div>
  {/if}

  <div class="phone-chat-body">
    <!-- The feed scrolls with the keyboard, so it takes focus -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="phone-feed"
      role="log"
      aria-label="Переписка"
      aria-live={phone.loadingOlder || !chat.data ? 'off' : 'polite'}
      tabindex="0"
      data-testid="phone-feed"
      data-loaded={!!chat.data}
      bind:this={feed}
      onscroll={watchScroll}
    >
      <span class="phone-feed-gap"></span>
      {#each items as message, index (message.id)}
        {@const day = formatDay(message.created_at)}
        {#if index === 0 || day !== formatDay(items[index - 1].created_at)}
          <span class="phone-day">{day}</span>
        {/if}
        {@const sendStatus = 'status' in message ? message.status : 'sent'}
        <MessageBubble
          {message}
          status={sendStatus}
          appearing={openedWithLast === null || (!!openedWithLast && isLaterMessage(message, openedWithLast))}
          deletable={canDelete && message.outgoing && sendStatus === 'sent'}
          confirming={confirmingId === message.id}
          onretry={() => phone.retryMessage(message.id)}
          ondelete={() => pressDelete(message.id)}
        />
      {/each}
    </div>
    {#if hasNewBelow}
      <div class="phone-new-messages">
        <SecondaryButton onclick={scrollToEnd} data-testid="phone-new-messages">
          <Icon name="chevron" />Новые сообщения
        </SecondaryButton>
      </div>
    {/if}
  </div>

  {#if phone.notice}<p class="phone-notice" role="alert" data-testid="phone-notice">{phone.notice}</p>{/if}
  {#if locked}
    <p class="phone-chat-lock" data-testid="phone-chat-lock" data-reason={locked}>{lockText}</p>
  {:else}
    <div class="phone-composer">
      {#if phone.profileId === 'master' && self}
        <p class="phone-owner" data-testid="phone-reply-as">Ответ от: <b>{partyName(self)}</b></p>
      {/if}
      <div class="phone-composer-row">
        <textarea
          rows="1"
          autocomplete="off"
          enterkeyhint="send"
          maxlength="1000"
          placeholder="Сообщение"
          aria-label="Сообщение"
          data-testid="phone-input"
          bind:this={input}
          bind:value={phone.draft}
          onkeydown={sendOnEnter}></textarea>
        <button
          type="button"
          class="phone-send"
          aria-label="Отправить"
          data-testid="phone-send"
          disabled={!phone.draft.trim() || !chat.data}
          onclick={send}
        >
          <Icon name="send" />
        </button>
      </div>
    </div>
  {/if}
{/if}

<style>
  .phone-chat-status {
    overflow: hidden;
    color: var(--text-muted);
    font: 400 12px/1.3 var(--font-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .phone-chat-status.is-online {
    color: var(--cyan-text);
  }

  .phone-contact-offer {
    flex: none;
    padding: 10px 14px;
    border-bottom: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .phone-chat-body {
    position: relative;
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .phone-feed {
    min-height: 0;
    flex: 1;
    display: flex;
    overflow-y: auto;
    flex-direction: column;
    gap: 8px;
    padding: 14px 12px;
    background:
      radial-gradient(color-mix(in srgb, var(--text-strong) 3%, transparent) 1px, transparent 1.5px) 0 0 / 18px 18px,
      var(--phone-screen);
    outline: none;
    overflow-anchor: none;
    overscroll-behavior: contain;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .phone-feed:focus-visible {
    box-shadow: inset 0 0 0 1px var(--cyan);
  }

  .phone-feed-gap {
    flex: 1;
  }

  .phone-day {
    flex: none;
    align-self: center;
    margin: 4px 0;
    padding: 6px 10px;
    border-radius: var(--radius-m);
    background: var(--phone-chrome);
    color: var(--text-muted);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.08em;
  }

  .phone-new-messages {
    position: absolute;
    right: 0;
    bottom: 12px;
    left: 0;
    display: flex;
    justify-content: center;
    pointer-events: none;

    :global(.secondary-button) {
      background: var(--phone-chrome);
      pointer-events: auto;
    }
  }

  .phone-chat-lock {
    flex: none;
    margin: 0;
    padding: 22px 14px 26px;
    border-top: 1px solid var(--phone-line);
    background: var(--phone-chrome);
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
    text-align: center;
  }

  .phone-composer {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 10px 16px;
    border-top: 1px solid var(--phone-line);
    background: var(--phone-chrome);

    > .phone-owner {
      padding: 0 8px;
    }
  }

  .phone-composer-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;

    textarea {
      min-width: 0;
      height: 44px;
      max-height: 124px;
      flex: 1;
      padding: 11px 16px;
      border: 1px solid var(--line);
      border-radius: var(--radius-phone-input);
      background: var(--phone-screen);
      color: var(--text);
      font: 400 14px/20px var(--font-text);
      outline: none;
      resize: none;
      scrollbar-color: var(--line) transparent;
      scrollbar-width: thin;
    }

    textarea::placeholder {
      color: var(--text-muted);
    }

    textarea:focus {
      border-color: var(--red);
    }
  }

  .phone-send {
    width: 44px;
    height: 44px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--red-deep);
    color: var(--text-strong);
    cursor: pointer;

    :global(.icon) {
      width: 20px;
      height: 20px;
    }
  }

  .phone-send:disabled {
    background: var(--line);
    cursor: default;
  }
</style>

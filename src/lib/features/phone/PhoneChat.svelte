<script lang="ts">
  // A conversation: header with the status, the feed and the input. The store reads, sends and marks as read.
  import { onDestroy, tick } from 'svelte'
  import { isLaterMessage, type PhoneMessage } from '../../repositories/phone.ts'
  import { phone, type PendingPhoneMessage } from '../../stores/phone.svelte.ts'
  import { presence } from '../../stores/presence.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import MessageBubble from './MessageBubble.svelte'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import PhoneContactForm from './PhoneContactForm.svelte'
  import PhoneHeader from './PhoneHeader.svelte'
  import { formatDay } from '../table/format.ts'
  import { conversationTitle, partyName } from './phone-names.ts'
  import { isViewingAsPlayer } from '../../view-as/view-as.ts'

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
  // A name typed before the window changed its size is still there
  let namingContact = $state(phone.contactNameDraft !== undefined)
  let feedHeight = $state(0)
  const locked = $derived(chat?.data?.locked ?? (phone.isViewing || isViewingAsPlayer ? 'view' : null))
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
        : locked === 'archived'
          ? 'Игрок больше не в игре'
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
    // On a touch screen the focus would bring the keyboard up over the messages before they are read
    if (input && !window.matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true })
    else feed?.focus({ preventScroll: true })
  })

  // The growing field, the on-screen keyboard and a notice above take the height from the feed
  $effect(() => {
    void feedHeight
    if (atBottom) scrollToEnd()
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
    phone.contactNameDraft = undefined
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
  <PhoneHeader
    back={{
      label: phone.otherUnreadCount
        ? `Назад к перепискам, непрочитанных в других: ${phone.otherUnreadCount}`
        : 'Назад к перепискам',
      count: phone.otherUnreadCount,
      onclick: () => phone.showScreen('messages'),
    }}
  >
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
  </PhoneHeader>
  {#if canNameContact && namingContact}
    <PhoneContactForm
      savedName={peer.name}
      draft={phone.contactNameDraft}
      ondraft={(name) => (phone.contactNameDraft = name)}
      onsave={(name) => phone.saveContact(peer.key, name)}
      onclose={closeContactForm}
    />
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
      bind:clientHeight={feedHeight}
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
        <span>
          <SecondaryButton onclick={scrollToEnd} data-testid="phone-new-messages">
            <Icon name="chevron" />Новые сообщения
          </SecondaryButton>
        </span>
      </div>
    {/if}
  </div>

  {#if phone.notice}
    <div class="phone-notice">
      <StatusMessage tone="error" role="alert" data-testid="phone-notice">{phone.notice}</StatusMessage>
    </div>
  {/if}
  {#if locked}
    <p class="phone-chat-lock" data-testid="phone-chat-lock" data-reason={locked}>{lockText}</p>
  {:else}
    <div class="phone-composer">
      {#if phone.profileId === 'master' && self}
        <p class="phone-owner" data-testid="phone-reply-as">Ответ от: <b>{partyName(self)}</b></p>
      {/if}
      <div class="phone-composer-row">
        <TextArea
          size="message"
          autocomplete="off"
          enterkeyhint="send"
          maxlength={1000}
          placeholder="Сообщение"
          aria-label="Сообщение"
          data-testid="phone-input"
          bind:element={input}
          bind:value={phone.draft}
          onkeydown={sendOnEnter}
        />
        <IconButton
          icon="send"
          size="large"
          tone="primary"
          label="Отправить"
          data-testid="phone-send"
          disabled={!phone.draft.trim() || !chat.data}
          onclick={send}
        />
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

    /* The button is translucent, and the messages scroll under it */
    span {
      border-radius: var(--radius-s);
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
  }
</style>

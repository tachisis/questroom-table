<script lang="ts">
  // The corner notification: one for all unread messages, with the newest sender. Stays until everything is read
  // or the cross hides it; the next message brings it back. Always mounted: a screen reader announces only what
  // changes inside a live region that is already on the page.
  import { phone } from '../../stores/phone.svelte.ts'
  import CountBadge from '../../ui/CountBadge.svelte'
  import Icon from '../../ui/Icon.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { conversationTitle, formatNewMessages, formatTime, partyName } from './phone-format.ts'

  const JUST_NOW_MS = 60_000

  let { assets }: { assets: TableAssetUrls } = $props()

  let now = $state(Date.now())
  let announcement = $state('')
  let announcedId = ''

  const last = $derived(phone.unread.at(-1))
  const isMaster = $derived(phone.profileId === 'master')
  const otherSenders = $derived(
    new Set(phone.unread.map((message) => `${message.self.key}|${message.peer.key}`)).size - 1,
  )
  const sender = $derived.by(() => {
    if (!last) return ''
    const name = isMaster ? conversationTitle(last.self, last.peer) : partyName(last.peer)
    return otherSenders > 0 ? `${name} и ещё ${otherSenders}` : name
  })

  $effect(() => {
    if (!last) return
    now = Date.now()
    const rest = Date.parse(last.created_at) + JUST_NOW_MS - now
    if (rest <= 0) return
    const timer = setTimeout(() => (now = Date.now()), rest)
    return () => clearTimeout(timer)
  })

  // Once per newest message: a counter that goes down after reading elsewhere is not news
  $effect(() => {
    if (!last || !phone.notificationVisible) {
      announcement = ''
    } else if (last.id !== announcedId) {
      announcedId = last.id
      announcement = `${formatNewMessages(phone.unread.length)}. ${sender}`
    }
  })

  function openLast() {
    if (!last || !phone.profileId) return
    phone.open({ owner: isMaster ? 'master' : `player:${phone.profileId}` })
    phone.openChat(last.peer, last.self)
  }
</script>

<p class="phone-notification-announcement" role="status" data-testid="phone-notification-announcement">
  {announcement}
</p>
{#if last && phone.notificationVisible}
  <div class="phone-notification" data-testid="phone-notification" data-count={phone.unread.length}>
    <button type="button" class="phone-notification-open" data-testid="phone-notification-open" onclick={openLast}>
      <span class="phone-notification-avatar">
        <PhoneAvatar party={last.peer} {assets} />
        <CountBadge count={phone.unread.length} />
      </span>
      <span class="phone-notification-text">
        <span class="phone-name">{formatNewMessages(phone.unread.length)}</span>
        <span class="phone-note" data-testid="phone-notification-sender">{sender}</span>
      </span>
      <span class="phone-time">
        {now - Date.parse(last.created_at) < JUST_NOW_MS ? 'сейчас' : formatTime(last.created_at)}
      </span>
    </button>
    <button
      type="button"
      class="phone-notification-hide"
      aria-label="Скрыть уведомление"
      title="Скрыть"
      data-testid="phone-notification-hide"
      onclick={() => phone.dismissNotification()}
    >
      <Icon name="close" />
    </button>
  </div>
{/if}

<style>
  /* For screen readers only */
  .phone-notification-announcement {
    position: fixed;
    width: 1px;
    height: 1px;
    overflow: hidden;
    margin: 0;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* 16 px above the 52 px bottom bar of every inner section */
  .phone-notification {
    position: fixed;
    z-index: 10;
    right: 16px;
    bottom: 68px;
    width: 370px;
    display: flex;
    align-items: stretch;
    border-radius: var(--radius-bubble);
    background: color-mix(in srgb, var(--phone-chrome) 95%, transparent);
    box-shadow:
      inset 0 0 0 1px var(--line),
      0 24px 60px var(--shadow-depth);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
    animation: phone-notification-in 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    backdrop-filter: blur(8px);
  }

  .phone-notification-open {
    min-width: 0;
    flex: 1;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 0 14px 16px;
    border: 0;
    border-radius: var(--radius-bubble);
    background: none;
    color: inherit;
    cursor: pointer;
    text-align: left;

    .phone-time {
      align-self: flex-start;
      padding-top: 4px;
    }
  }

  .phone-notification-avatar {
    position: relative;
    flex: none;

    :global(.phone-avatar) {
      width: 44px;
      height: 44px;
    }

    :global(.count-badge) {
      position: absolute;
      top: -4px;
      right: -6px;
    }
  }

  .phone-notification-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .phone-notification-hide {
    width: 44px;
    flex: none;
    display: grid;
    justify-items: center;
    padding: 14px 0 0;
    border: 0;
    border-radius: var(--radius-bubble);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }

  @keyframes phone-notification-in {
    from {
      opacity: 0;
      transform: translateY(28px) scale(0.96);
    }
  }

  @media (hover: hover) {
    .phone-notification:hover {
      box-shadow:
        inset 0 0 0 1px var(--red-deep),
        0 24px 60px var(--shadow-depth);
    }

    .phone-notification-hide:hover {
      color: var(--text-strong);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .phone-notification {
      animation: none;
    }
  }
</style>

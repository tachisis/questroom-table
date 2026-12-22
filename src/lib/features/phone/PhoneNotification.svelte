<script lang="ts">
  // The corner notification: one for all unread messages, with the newest sender. After COLLAPSE_AFTER_MS it folds
  // into an icon with the counter; the cross hides it completely. The next message brings the card back. Always mounted: a screen reader announces only what
  // changes inside a live region that is already on the page.
  import { phone } from '../../stores/phone.svelte.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneNotificationCard from './PhoneNotificationCard.svelte'
  import { formatNewMessages, formatTime } from './phone-format.ts'
  import { incomingTitle, partyName } from './phone-names.ts'

  const JUST_NOW_MS = 60_000
  const COLLAPSE_AFTER_MS = 8000

  let { assets }: { assets: TableAssetUrls } = $props()

  let now = $state(Date.now())
  let announcement = $state('')
  let announcedId = ''
  // Messages the participant had time to see on the card
  let collapsedIds = $state<string[]>([])
  let held = $state(false)
  let visibility = $state<DocumentVisibilityState>('visible')

  const last = $derived(phone.unread.at(-1))
  const isMaster = $derived(phone.profileId === 'master')
  const otherSenders = $derived(
    new Set(phone.unread.map((message) => `${message.self.key}|${message.peer.key}`)).size - 1,
  )
  const sender = $derived.by(() => {
    if (!last) return ''
    const name = isMaster ? incomingTitle(last.self, last.peer) : partyName(last.peer)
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

  const collapsed = $derived(phone.unread.every((message) => collapsedIds.includes(message.id)))
  const cardShown = $derived(phone.notificationVisible && !collapsed)

  // The countdown starts over with a new message and waits while the card is in use or the browser tab is hidden
  $effect(() => {
    void last?.id
    if (!cardShown || held || visibility !== 'visible') return
    const timer = setTimeout(() => (collapsedIds = phone.unread.map((message) => message.id)), COLLAPSE_AFTER_MS)
    return () => clearTimeout(timer)
  })

  // A removed card sends no mouseleave
  $effect(() => {
    if (!cardShown) held = false
  })

  function openLast() {
    if (!last || !phone.profileId) return
    phone.open({ owner: isMaster ? 'master' : `player:${phone.profileId}` })
    phone.openChat(last.peer, last.self)
  }
</script>

<svelte:document bind:visibilityState={visibility} />

<p class="phone-notification-announcement" role="status" data-testid="phone-notification-announcement">
  {announcement}
</p>
{#if last && phone.notificationVisible}
  <PhoneNotificationCard
    party={last.peer}
    {assets}
    {sender}
    count={phone.unread.length}
    time={now - Date.parse(last.created_at) < JUST_NOW_MS ? 'сейчас' : formatTime(last.created_at)}
    {collapsed}
    onhold={(value) => (held = value)}
    onopen={openLast}
    onhide={() => phone.dismissNotification()}
  />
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
</style>

<script lang="ts">
  // The corner notification of a player: what they have got and not opened yet. Folds as the phone's one, without a
  // sound. Always mounted: a screen reader announces only what changes inside a live region that is already on the page.
  import type { Handout } from '../../repositories/handouts.ts'
  import { handouts, receiptKeyOf } from '../../stores/handouts.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import CornerNotification from '../../ui/CornerNotification.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { NotificationFold } from '../../ui/notification-fold.svelte.ts'

  // What the master shows on the table is seen there at once: the card must not flash before that
  const SETTLE_MS = 600
  const freshKeys = $derived(handouts.fresh.map(receiptKeyOf).join())
  let settledKeys = $state('')
  $effect(() => {
    const keys = freshKeys
    const timer = setTimeout(() => (settledKeys = keys), SETTLE_MS)
    return () => clearTimeout(timer)
  })

  const items = $derived(handouts.fresh.filter((handout) => settledKeys.includes(receiptKeyOf(handout))))
  const visible = $derived(items.length > 0 && !handouts.isNotificationHidden && !handouts.viewer)
  const fold = new NotificationFold(
    () => items.map(receiptKeyOf).reverse(),
    () => visible,
  )

  function describe(handout: Handout) {
    if (handout.news?.kind === 'given') return 'У тебя новая вещь'
    if (handout.news?.kind === 'shown' && handout.owner) return `${profiles.nameOf(handout.owner)} показывает тебе вещь`
    return 'Новая находка'
  }
  const title = $derived(items.length > 1 ? `Новые находки · ${items.length}` : items[0] ? describe(items[0]) : '')
  const text = $derived(items.length > 1 ? 'Нажми, чтобы посмотреть' : (items[0]?.title ?? ''))

  // Once per new handout: a counter that goes down after opening one is not news
  let announcement = $state('')
  let announcedKey = ''
  $effect(() => {
    const newest = items[0]
    if (!visible || !newest) announcement = ''
    else if (receiptKeyOf(newest) !== announcedKey) {
      announcedKey = receiptKeyOf(newest)
      announcement = `${title}. ${text}`
    }
  })
</script>

<p class="handout-notification-announcement" role="status">{announcement}</p>
{#if visible}
  <CornerNotification
    label="Уведомление о находке"
    icon="document"
    foldedLabel="{title}. {text}"
    {title}
    {text}
    count={items.length}
    folded={fold.folded}
    testId="handout-notification"
    onopen={handouts.openFresh}
    onhide={handouts.hideNotification}
    onhold={(value) => (fold.held = value)}
  >
    {#snippet picture()}<span class="handout-notification-icon"><Icon name="document" /></span>{/snippet}
  </CornerNotification>
{/if}

<style>
  /* For screen readers only */
  .handout-notification-announcement {
    position: fixed;
    width: 1px;
    height: 1px;
    overflow: hidden;
    margin: 0;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .handout-notification-icon {
    width: 44px;
    height: 44px;
    display: grid;
    border-radius: var(--radius-m);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 50%, transparent);
    color: var(--cyan-text);
    place-items: center;

    :global(.icon) {
      width: 22px;
      height: 22px;
    }
  }
</style>

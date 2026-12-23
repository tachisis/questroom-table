<script lang="ts">
  // The card in the corner of the page: who wrote and how many messages wait. PhoneNotification decides when to show it.
  import type { PhoneParty } from '../../repositories/phone.ts'
  import CountBadge from '../../ui/CountBadge.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { formatNewMessages } from './phone-format.ts'

  interface Props {
    party: PhoneParty
    assets: Pick<TableAssetUrls, 'url'>
    sender: string
    count: number
    time: string
    onopen: () => void
    onhide: () => void
    // Folded: only the phone icon with the counter
    collapsed?: boolean
    // The pointer or the focus is on the card: it must not fold under the hand
    onhold?: (held: boolean) => void
  }

  let { party, assets, sender, count, time, onopen, onhide, collapsed = false, onhold }: Props = $props()

  type CardEvent = Event & { currentTarget: HTMLElement }

  // The pointer leaves while the focus stays inside, or the other way round: the card is still in use
  function releaseUnlessUsed({ currentTarget: card }: CardEvent, focused: EventTarget | null) {
    onhold?.(card.matches(':hover') || (focused instanceof Node && card.contains(focused)))
  }
</script>

{#if collapsed}
  <div
    class="phone-notification is-collapsed"
    data-testid="phone-notification"
    data-count={count}
    data-state="collapsed"
  >
    <IconButton
      icon="phone"
      size="large"
      tone="plain"
      label="{formatNewMessages(count)}. {sender}"
      data-testid="phone-notification-open"
      onclick={onopen}
    />
    <CountBadge {count} />
  </div>
{:else}
  <div
    class="phone-notification"
    role="group"
    aria-label="Уведомление телефона"
    data-testid="phone-notification"
    data-count={count}
    data-state="open"
    onmouseenter={() => onhold?.(true)}
    onmouseleave={(event) => releaseUnlessUsed(event, document.activeElement)}
    onfocusin={() => onhold?.(true)}
    onfocusout={(event) => releaseUnlessUsed(event, event.relatedTarget)}
  >
    <button type="button" class="phone-notification-open" data-testid="phone-notification-open" onclick={onopen}>
      <span class="phone-notification-avatar">
        <PhoneAvatar {party} {assets} size="large" />
        <CountBadge {count} />
      </span>
      <span class="phone-notification-text">
        <span class="phone-name">{formatNewMessages(count)}</span>
        <span class="phone-note" data-testid="phone-notification-sender">{sender}</span>
      </span>
      <span class="phone-time">{time}</span>
    </button>
    <IconButton
      icon="close"
      size="large"
      tone="plain"
      label="Скрыть уведомление"
      data-testid="phone-notification-hide"
      onclick={onhide}
    />
  </div>
{/if}

<style>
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

  .phone-notification.is-collapsed {
    width: auto;
    border-radius: 50%;
    animation-duration: 0.3s;

    :global(.count-badge) {
      position: absolute;
      top: -4px;
      right: -4px;
    }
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
  }

  @media (prefers-reduced-motion: reduce) {
    .phone-notification {
      animation: none;
    }
  }
</style>

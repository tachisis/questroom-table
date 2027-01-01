<!--
@component
A notification in the corner of the page: a card, or an icon with a counter when folded. The parent decides when to show it and where it stands (NotificationFold, PhoneLayer).

**Use for:** something new arrived while the user does something else.

**Not for:** a status next to an action (StatusMessage); a lost connection (ConnectionStrip).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import CountBadge from './CountBadge.svelte'
  import type { IconName } from './Icon.svelte'
  import IconButton from './IconButton.svelte'

  interface Props {
    /** What it is, for a screen reader */
    label: string
    /** The folded icon and what a screen reader says about it */
    icon: IconName
    foldedLabel: string
    title: string
    text: string
    time?: string
    count: number
    folded?: boolean
    /** Stands on the left, 44 px and larger */
    picture: Snippet
    /** The beginning of data-testid */
    testId: string
    onopen: () => void
    onhide: () => void
    onhold?: (held: boolean) => void
  }

  let {
    label,
    icon,
    foldedLabel,
    title,
    text,
    time,
    count,
    folded = false,
    picture,
    testId,
    onopen,
    onhide,
    onhold,
  }: Props = $props()

  type CardEvent = Event & { currentTarget: HTMLElement }

  // The pointer leaves while the focus stays inside, or the other way round: the card is still in use
  function releaseUnlessUsed({ currentTarget: card }: CardEvent, focused: EventTarget | null) {
    onhold?.(card.matches(':hover') || (focused instanceof Node && card.contains(focused)))
  }
</script>

{#if folded}
  <div class="corner-notification is-folded" data-testid={testId} data-count={count} data-state="collapsed">
    <IconButton {icon} size="large" tone="plain" label={foldedLabel} data-testid="{testId}-open" onclick={onopen} />
    <CountBadge {count} />
  </div>
{:else}
  <div
    class="corner-notification"
    role="group"
    aria-label={label}
    data-testid={testId}
    data-count={count}
    data-state="open"
    onmouseenter={() => onhold?.(true)}
    onmouseleave={(event) => releaseUnlessUsed(event, document.activeElement)}
    onfocusin={() => onhold?.(true)}
    onfocusout={(event) => releaseUnlessUsed(event, event.relatedTarget)}
  >
    <button type="button" class="corner-notification-open" data-testid="{testId}-open" onclick={onopen}>
      <span class="corner-notification-picture">
        {@render picture()}
        <CountBadge {count} />
      </span>
      <span class="corner-notification-text">
        <b data-testid="{testId}-title">{title}</b>
        <span data-testid="{testId}-text">{text}</span>
      </span>
      {#if time}<span class="corner-notification-time">{time}</span>{/if}
    </button>
    <IconButton
      icon="close"
      size="large"
      tone="plain"
      label="Скрыть уведомление"
      data-testid="{testId}-hide"
      onclick={onhide}
    />
  </div>
{/if}

<style>
  .corner-notification {
    position: relative;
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
    animation: corner-notification-in 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    backdrop-filter: blur(8px);
  }

  .corner-notification.is-folded {
    width: auto;
    border-radius: 50%;
    animation-duration: 0.3s;

    :global(.count-badge) {
      position: absolute;
      top: -4px;
      right: -4px;
    }
  }

  .corner-notification-open {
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
  }

  .corner-notification-picture {
    position: relative;
    flex: none;

    :global(.count-badge) {
      position: absolute;
      top: -4px;
      right: -6px;
    }
  }

  .corner-notification-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      font: 600 15px/1.25 var(--font-text);
    }

    span {
      color: var(--text-muted);
      font: 400 13px/1.3 var(--font-text);
    }
  }

  .corner-notification-time {
    flex: none;
    align-self: flex-start;
    padding-top: 4px;
    color: var(--text-muted);
    font: 400 11px/1 var(--font-mono);
  }

  @keyframes corner-notification-in {
    from {
      opacity: 0;
      transform: translateY(28px) scale(0.96);
    }
  }

  @media (hover: hover) {
    .corner-notification:hover {
      box-shadow:
        inset 0 0 0 1px var(--red-deep),
        0 24px 60px var(--shadow-depth);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .corner-notification {
      animation: none;
    }
  }
</style>

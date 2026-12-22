<script lang="ts">
  // One message: incoming on the left, outgoing on the right in red. The master may delete a sent one for everyone:
  // the first press asks, the second deletes (the parent keeps which message is being asked about).
  import type { PhoneMessage } from '../../repositories/phone.ts'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { formatTime } from './phone-format.ts'

  interface Props {
    message: PhoneMessage
    status?: 'sent' | 'sending' | 'failed'
    appearing?: boolean
    deletable?: boolean
    confirming?: boolean
    onretry?: () => void
    ondelete?: () => void
  }

  let {
    message,
    status = 'sent',
    appearing = false,
    deletable = false,
    confirming = false,
    onretry,
    ondelete,
  }: Props = $props()
</script>

<div
  class="message-bubble"
  class:is-outgoing={message.outgoing}
  class:is-failed={status === 'failed'}
  class:is-appearing={appearing}
  data-testid="message-bubble"
  data-message-id={message.id}
  data-side={message.outgoing ? 'outgoing' : 'incoming'}
  data-status={status}
>
  <p>{message.body}</p>
  <span class="message-bubble-time">
    {#if status === 'sending'}Отправляется…{:else}{formatTime(
        message.created_at,
      )}{#if message.outgoing && status === 'sent'}{' ✓✓'}{/if}{/if}
  </span>
  {#if deletable}
    <button
      type="button"
      class="message-bubble-delete"
      class:is-confirming={confirming}
      aria-label="Удалить сообщение у всех"
      title="Удалить у всех"
      data-testid="message-delete"
      onclick={ondelete}
    >
      <Icon name="trash" />
    </button>
  {/if}
</div>
{#if status === 'failed'}
  <div class="message-bubble-note">
    Не отправлено
    <SecondaryButton onclick={onretry} data-testid="message-retry">Повторить</SecondaryButton>
  </div>
{:else if confirming}
  <div class="message-bubble-note">
    Пропадёт и у игрока
    <SecondaryButton tone="confirm" onclick={ondelete} data-testid="message-delete-confirm">
      Точно удалить?
    </SecondaryButton>
  </div>
{/if}

<style>
  .message-bubble {
    position: relative;
    max-width: 88%;
    flex: none;
    align-self: flex-start;
    padding: 10px 12px 8px;
    border-radius: var(--radius-bubble);
    border-bottom-left-radius: var(--radius-bubble-tail);
    background: var(--phone-bubble-in);
    color: var(--text);
    font: 400 14px/1.45 var(--font-text);

    p {
      margin: 0 0 6px;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
  }

  .message-bubble.is-outgoing {
    align-self: flex-end;
    border-bottom-left-radius: var(--radius-bubble);
    border-bottom-right-radius: var(--radius-bubble-tail);
    background: var(--phone-bubble-out);

    .message-bubble-time {
      color: var(--button-loading-text);
    }
  }

  .message-bubble.is-failed {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red);
  }

  .message-bubble.is-appearing {
    animation: message-bubble-in 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  .message-bubble-time {
    display: block;
    color: var(--text-muted);
    font: 400 11px/1 var(--font-mono);
    text-align: right;
  }

  .message-bubble-delete {
    position: absolute;
    right: calc(100% + 2px);
    bottom: 0;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    transition:
      opacity 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 18px;
      height: 18px;
    }
  }

  /* the hit area reaches 44 px */
  .message-bubble-delete::before {
    position: absolute;
    inset: -4px;
    content: '';
  }

  .message-bubble-delete.is-confirming {
    color: var(--red-text);
  }

  .message-bubble-note {
    flex: none;
    align-self: flex-end;
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--red-text);
    font: 400 12px/1 var(--font-text);
  }

  @keyframes message-bubble-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.97);
    }

    to {
      opacity: 1;
      transform: none;
    }
  }

  @media (hover: hover) {
    .message-bubble-delete:not(.is-confirming, :focus-visible) {
      opacity: 0;
    }

    .message-bubble:hover {
      .message-bubble-delete {
        opacity: 1;
      }
    }

    .message-bubble-delete:hover {
      color: var(--red-text);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .message-bubble.is-appearing {
      animation: none;
    }
  }
</style>

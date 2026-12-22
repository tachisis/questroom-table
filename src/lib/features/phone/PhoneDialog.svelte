<script lang="ts">
  // The phone over the whole page: a modal <dialog> with the body and the animations of questroom-game.
  // Mounted while the phone is open; the store decides what it shows.
  import { onDestroy, onMount } from 'svelte'
  import { phone } from '../../stores/phone.svelte.ts'
  import CountBadge from '../../ui/CountBadge.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAddContact from './PhoneAddContact.svelte'
  import PhoneChat from './PhoneChat.svelte'
  import PhoneCompose from './PhoneCompose.svelte'
  import PhoneContacts from './PhoneContacts.svelte'
  import PhoneMessageList from './PhoneMessageList.svelte'
  import { playerNick } from './phone-format.ts'

  const CLOSE_MS = 500

  let { assets }: { assets: TableAssetUrls } = $props()

  let dialog = $state<HTMLDialogElement>()
  let heading = $state<HTMLElement>()
  let closing = $state(false)
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let pressedOutside = false

  const ownerLabel = $derived(
    phone.owner === 'master'
      ? 'Телефон мастера'
      : `Телефон · ${playerNick(phone.owner ?? '') || phone.ownerName}${phone.isViewing ? ' · только просмотр' : ''}`,
  )

  onMount(() => dialog?.showModal())

  // Lists put focus on their title: the pressed button is gone, and focus must not fall out of the phone
  $effect(() => {
    void phone.screen
    heading?.focus({ preventScroll: true })
  })

  onDestroy(() => {
    clearTimeout(closeTimer)
    const { opener } = phone
    // After the dialog leaves the page; the notification that opened the phone may be gone by then
    setTimeout(() => {
      const target = opener?.isConnected ? opener : document.querySelector<HTMLElement>('.inner-layout-content')
      if (!phone.isOpen) target?.focus({ preventScroll: true })
    })
  })

  function close() {
    if (closing) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      phone.close()
      return
    }
    closing = true
    closeTimer = setTimeout(() => phone.close(), CLOSE_MS)
  }

  // Sections close their own panels on Esc: the key must not reach them from under the phone
  function holdEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') event.stopPropagation()
  }
</script>

<!-- A press on the dimmed page closes the phone; the keyboard has Esc and the close button -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class="phone-dialog"
  class:is-closing={closing}
  aria-label={ownerLabel}
  data-testid="phone-dialog"
  data-owner={phone.owner}
  data-screen={phone.screen}
  bind:this={dialog}
  onkeydown={holdEscape}
  oncancel={(event) => {
    event.preventDefault()
    close()
  }}
  onclose={() => phone.close()}
  onpointerdown={(event) => (pressedOutside = event.target === dialog)}
  onclick={(event) => {
    // A selection dragged out of the phone ends in a click on the page: that is not a close
    if (event.target === dialog && pressedOutside) close()
  }}
>
  <div class="phone-frame">
    <button
      type="button"
      class="phone-close"
      aria-label="Закрыть телефон"
      title="Закрыть"
      data-testid="phone-close"
      onclick={close}
    >
      <Icon name="close" />
    </button>
    <div class="phone-screen">
      <span class="phone-camera" aria-hidden="true"></span>
      {#if phone.screen === 'chat'}
        {#key `${phone.chat?.self}|${phone.chat?.peer}`}<PhoneChat {assets} />{/key}
      {:else if phone.screen === 'add'}
        <PhoneAddContact {assets} />
      {:else if phone.screen === 'compose'}
        <PhoneCompose />
      {:else}
        <header class="phone-header">
          <div class="phone-header-text">
            <h2 class="phone-title" tabindex="-1" bind:this={heading}>
              {phone.screen === 'contacts' ? 'Контакты' : 'Сообщения'}
            </h2>
            <p class="phone-owner" data-testid="phone-owner">{ownerLabel}</p>
          </div>
        </header>
        {#if phone.owner === 'master' && phone.screen === 'messages'}
          <div class="phone-compose-open">
            <SecondaryButton wide onclick={() => phone.showScreen('compose')} data-testid="phone-compose-open">
              <Icon name="plus" />Новое сообщение
            </SecondaryButton>
          </div>
        {/if}
        {#if phone.screen === 'contacts'}<PhoneContacts {assets} />{:else}<PhoneMessageList {assets} />{/if}
      {/if}
      {#if phone.screen !== 'chat' && phone.notice}
        <p class="phone-notice" role="alert" data-testid="phone-notice">{phone.notice}</p>
      {/if}
      {#if phone.connectionLost}
        <p class="phone-notice" role="status" data-testid="phone-connection">Нет связи с сервером. Пробую ещё раз…</p>
      {/if}
      {#if phone.screen === 'messages' || phone.screen === 'contacts'}
        <div class="phone-tabs" role="tablist" aria-label="Разделы телефона">
          <button
            type="button"
            role="tab"
            class="phone-tab"
            aria-selected={phone.screen === 'messages'}
            data-testid="phone-tab-messages"
            onclick={() => phone.showScreen('messages')}
          >
            <Icon name="message" />Сообщения
            <CountBadge count={phone.otherUnreadCount} />
          </button>
          <button
            type="button"
            role="tab"
            class="phone-tab"
            aria-selected={phone.screen === 'contacts'}
            data-testid="phone-tab-contacts"
            onclick={() => phone.showScreen('contacts')}
          >
            <Icon name="person" />Контакты
          </button>
        </div>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .phone-dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    overflow: hidden;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font-family: var(--font-text);
    -webkit-font-smoothing: antialiased;
  }

  .phone-dialog[open] {
    display: grid;
    place-items: center;
  }

  .phone-dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 65%, transparent);
    backdrop-filter: blur(3px);
    animation: phone-backdrop-in 1.2s ease both;
  }

  .phone-frame {
    position: relative;

    --phone-height: min(calc(100dvh - 40px), 860px);

    width: calc(var(--phone-height) * 9 / 19);
    height: var(--phone-height);
    padding: 10px;
    border-radius: var(--radius-phone);
    background: var(--phone-body);
    box-shadow:
      0 0 0 1px var(--line),
      0 0 0 4px var(--surface-disabled),
      0 60px 140px var(--shadow-depth),
      0 0 90px color-mix(in srgb, var(--red-deep) 18%, transparent);
    animation: phone-in 1.5s cubic-bezier(0.16, 0.84, 0.24, 1) both;
  }

  .phone-dialog.is-closing {
    .phone-frame {
      animation: phone-out 0.5s ease-in both;
    }
  }

  .phone-dialog.is-closing::backdrop {
    animation: phone-backdrop-out 0.5s ease both;
  }

  .phone-screen {
    position: relative;
    height: 100%;
    display: flex;
    overflow: hidden;
    flex-direction: column;
    border-radius: var(--radius-phone-screen);
    background: var(--phone-screen);
  }

  .phone-camera {
    position: absolute;
    z-index: 2;
    top: 10px;
    left: 50%;
    width: 92px;
    height: 26px;
    border-radius: var(--radius-pill);
    background: var(--phone-body);
    transform: translateX(-50%);
  }

  .phone-close {
    position: absolute;
    top: -6px;
    right: -58px;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 20px;
      height: 20px;
    }
  }

  .phone-compose-open {
    flex: none;
    padding: 12px 14px;
    border-bottom: 1px solid var(--phone-line);
  }

  .phone-tabs {
    flex: none;
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 0 14px 12px;
    border-top: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .phone-tab {
    position: relative;
    height: 56px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    font: 500 12px/1 var(--font-text);

    :global(.icon) {
      width: 20px;
      height: 20px;
    }

    :global(.count-badge) {
      position: absolute;
      top: 5px;
      left: calc(50% + 10px);
    }
  }

  .phone-tab[aria-selected='true'] {
    color: var(--text-title);
  }

  .phone-tab[aria-selected='true']::before {
    position: absolute;
    top: -1px;
    right: 24%;
    left: 24%;
    height: 2px;
    background: var(--red);
    content: '';
  }

  @keyframes phone-in {
    0% {
      filter: blur(8px);
      opacity: 0;
      transform: translateY(110px) rotate(-5deg) scale(0.88);
    }

    50% {
      filter: blur(0);
      opacity: 1;
    }

    100% {
      filter: none;
      opacity: 1;
      transform: none;
    }
  }

  @keyframes phone-out {
    to {
      opacity: 0;
      transform: translateY(70px) scale(0.94);
    }
  }

  @keyframes phone-backdrop-in {
    from {
      opacity: 0;
    }
  }

  @keyframes phone-backdrop-out {
    to {
      opacity: 0;
    }
  }

  @media (hover: hover) {
    .phone-close:hover {
      box-shadow: inset 0 0 0 1px var(--red);
      color: var(--red-text);
    }

    .phone-tab:hover {
      color: var(--text-title);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .phone-dialog::backdrop,
    .phone-frame {
      animation: none;
    }
  }
</style>

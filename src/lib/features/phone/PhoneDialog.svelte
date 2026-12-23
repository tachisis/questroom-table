<script lang="ts">
  // The phone over the whole page: a modal <dialog> with the body and the animations of questroom-game.
  // Mounted while the phone is open; the store decides what it shows.
  import { onDestroy, onMount } from 'svelte'
  import { phone } from '../../stores/phone.svelte.ts'
  import IconButton from '../../ui/IconButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneScreens from './PhoneScreens.svelte'
  import { playerNick } from './phone-names.ts'

  const CLOSE_MS = 500

  let { assets }: { assets: TableAssetUrls } = $props()

  let dialog = $state<HTMLDialogElement>()
  let closing = $state(false)
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let pressedOutside = false

  const ownerLabel = $derived(
    phone.owner === 'master'
      ? 'Телефон мастера'
      : `Телефон · ${playerNick(phone.owner ?? '') || phone.ownerName}${phone.isViewing ? ' · только просмотр' : ''}`,
  )

  onMount(() => dialog?.showModal())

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
    <span class="phone-close">
      <IconButton icon="close" size="large" label="Закрыть телефон" data-testid="phone-close" onclick={close} />
    </span>
    <div class="phone-screen">
      <span class="phone-camera" aria-hidden="true"></span>
      <PhoneScreens {assets} {ownerLabel} />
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
    /* the header of every screen goes under the camera */
    --phone-camera-space: 36px;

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

  @media (prefers-reduced-motion: reduce) {
    .phone-dialog::backdrop,
    .phone-frame {
      animation: none;
    }
  }
</style>

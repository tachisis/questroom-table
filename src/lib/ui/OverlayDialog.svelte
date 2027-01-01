<!--
@component
A window over the whole page; the section under it stays as it is. Mounted while it is open. Esc, the cross and a press outside close it. With `onback`, Esc and the arrow lead one step back first.

**Use for:** reading or choosing something without leaving the section.

**Not for:** a panel that is the screen itself (DialogPanel); a yes/no before removing (ConfirmButton).
-->

<script lang="ts">
  import { onDestroy, onMount, type Snippet } from 'svelte'
  import BlockTitle from './BlockTitle.svelte'
  import IconButton from './IconButton.svelte'

  interface Props {
    title: string
    closeLabel?: string
    /** px, never wider than the page */
    width?: number
    /** Always of the full height; otherwise as high as the content */
    tall?: boolean
    /** The beginning of data-testid */
    testId: string
    onback?: () => void
    /** Something open inside the window closes first: true when Esc has done that, wherever the focus is */
    onescape?: () => boolean
    onclose: () => void
    children: Snippet
  }

  let {
    title,
    closeLabel = 'Закрыть',
    width = 1040,
    tall = false,
    testId,
    onback,
    onescape,
    onclose,
    children,
  }: Props = $props()
  const uid = $props.id()

  let dialog = $state<HTMLDialogElement>()
  let pressedOutside = false
  const opener = document.activeElement

  onMount(() => dialog?.showModal())

  onDestroy(() => {
    // After the dialog leaves the page
    setTimeout(() => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    })
  })

  function handleEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    // Sections close their own panels on Esc: the key must not reach them from under the window
    event.stopPropagation()
    const isHandled = onescape?.() ?? false
    if (!isHandled && !onback) return
    event.preventDefault()
    if (!isHandled) onback?.()
  }
</script>

<!-- The focus is lost when the pressed button leaves together with the old content: the key then goes past the window -->
<svelte:window
  onkeydowncapture={(event) => {
    if (document.activeElement === document.body) handleEscape(event)
  }}
/>

<!-- A press on the dimmed page closes the window; the keyboard has Esc and the close button -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class="overlay-dialog"
  aria-labelledby="{uid}-title"
  data-testid={testId}
  bind:this={dialog}
  onkeydown={handleEscape}
  {onclose}
  onpointerdown={(event) => (pressedOutside = event.target === dialog)}
  onclick={(event) => {
    // A selection dragged out of the text ends in a click on the page: that is not a close
    if (event.target === dialog && pressedOutside) onclose()
  }}
>
  <div class="overlay-dialog-panel" class:is-tall={tall} style:--overlay-width="{width}px">
    <span class="iridescent-border" aria-hidden="true"></span>
    <header>
      {#if onback}<IconButton icon="left" label="Назад" data-testid="{testId}-back" onclick={onback} />{/if}
      <BlockTitle wrap id="{uid}-title" data-testid="{testId}-title">{title}</BlockTitle>
      <IconButton icon="close" label={closeLabel} data-testid="{testId}-close" onclick={onclose} />
    </header>
    {@render children()}
  </div>
</dialog>

<style>
  .overlay-dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: 400 13px/1.45 var(--font-text);
  }

  .overlay-dialog[open] {
    display: grid;
    place-items: center;
  }

  .overlay-dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 65%, transparent);
    backdrop-filter: blur(3px);
  }

  .overlay-dialog-panel {
    position: relative;
    width: min(var(--overlay-width), 100vw - 64px);
    max-height: min(720px, 100vh - 64px);
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px 24px 24px;
    border-radius: var(--radius-l);
    background: var(--bg);
    box-shadow:
      0 0 22px color-mix(in srgb, var(--cyan) 18%, transparent),
      0 30px 80px var(--shadow-depth);

    > .iridescent-border {
      opacity: 0.25;
      animation: none;

      --angle: 200deg;
    }

    header {
      flex: none;
      display: flex;
      align-items: center;
      gap: 12px;

      :global(.block-title) {
        flex: 1;
      }
    }
  }

  .overlay-dialog-panel.is-tall {
    height: min(720px, 100vh - 64px);
  }
</style>

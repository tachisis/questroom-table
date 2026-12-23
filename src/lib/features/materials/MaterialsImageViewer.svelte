<script lang="ts" module>
  export interface ViewerImage {
    // Stays the same while the list behind the viewer is read again
    key: string
    url: string | null
    caption: string
    // Stands under the picture
    note?: string
  }
</script>

<script lang="ts">
  // One picture over the whole page, with arrows between the pictures of the same location. No download button.
  import { onMount } from 'svelte'
  import IconButton from '../../ui/IconButton.svelte'

  interface Props {
    title: string
    images: ViewerImage[]
    // The picture on the screen; the parent closes the viewer when it is no longer in the list
    current: string
    onclose: () => void
  }

  let { title, images, current = $bindable(), onclose }: Props = $props()

  let dialog = $state<HTMLDialogElement>()
  const index = $derived(images.findIndex((image) => image.key === current))
  const image = $derived(images[index])

  onMount(() => dialog?.showModal())

  function show(offset: number) {
    const next = images[index + offset]
    if (next) current = next.key
  }

  function handleKey(event: KeyboardEvent) {
    // Sections close their own panels on Esc: the key must not reach them from under the picture
    if (event.key === 'Escape') event.stopPropagation()
    if (event.key === 'ArrowLeft') show(-1)
    if (event.key === 'ArrowRight') show(1)
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  class="materials-viewer"
  aria-label="{title}: просмотр"
  data-testid="materials-viewer"
  bind:this={dialog}
  onkeydown={handleKey}
  {onclose}
>
  <header>
    <p aria-live="polite">
      <b>{title}</b>{image ? ` · ${image.caption}` : ''}{images.length > 1 ? ` · ${index + 1} из ${images.length}` : ''}
    </p>
    <IconButton icon="close" label="Закрыть просмотр" data-testid="materials-viewer-close" onclick={onclose} />
  </header>
  <div class="materials-viewer-stage" class:is-single={images.length < 2}>
    {#if images.length > 1}
      <IconButton
        icon="left"
        size="large"
        label="Предыдущее изображение"
        data-testid="materials-viewer-previous"
        disabled={index <= 0}
        onclick={() => show(-1)}
      />
    {/if}
    <div class="materials-viewer-picture">
      {#if image?.url}<img src={image.url} alt={image.caption} data-testid="materials-viewer-image" />{/if}
    </div>
    {#if images.length > 1}
      <IconButton
        icon="right"
        size="large"
        label="Следующее изображение"
        data-testid="materials-viewer-next"
        disabled={index >= images.length - 1}
        onclick={() => show(1)}
      />
    {/if}
  </div>
  {#if image?.note}<p class="materials-viewer-note" data-testid="materials-viewer-note">{image.note}</p>{/if}
</dialog>

<style>
  .materials-viewer {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 16px;
    border: 0;
    background: color-mix(in srgb, var(--bg) 96%, transparent);
    color: var(--text-2);

    header {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    p {
      margin: 0;
      font: 500 13px/1.4 var(--font-mono);
    }

    b {
      color: var(--text);
      font-weight: 500;
    }

    p.materials-viewer-note {
      flex: none;
      max-height: 20%;
      overflow: hidden auto;
      color: var(--text);
      font: 400 14px/1.45 var(--font-text);
      overflow-wrap: anywhere;
      text-align: center;
      white-space: pre-line;
    }
  }

  .materials-viewer[open] {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .materials-viewer-stage {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) 48px;
    place-items: center center;
    gap: 16px;
  }

  .materials-viewer-stage.is-single {
    grid-template-columns: minmax(0, 1fr);
  }

  .materials-viewer-picture {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
</style>

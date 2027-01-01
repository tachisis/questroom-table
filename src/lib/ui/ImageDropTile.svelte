<!--
@component
Dashed tile that takes images by click or drag-and-drop and hands them to the form one by one. `shape`: photo (156:100), map (16:10), row (a 44 px line in a narrow form) or button, which looks like SecondaryButton; its hint goes outside. `format`: photo takes JPEG, PNG and WebP, svg only SVG.

**Use for:** adding pictures to a set or a list of them.

**Not for:** one picture with a preview, replace and remove (ImageUpload).
-->

<script lang="ts">
  import Icon from './Icon.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  interface Props {
    label: string
    hint?: string
    testId: string
    disabled?: boolean
    busy?: boolean
    multiple?: boolean
    shape?: 'photo' | 'map' | 'row' | 'button'
    format?: 'photo' | 'svg'
    onFiles: (files: File[]) => void
    onRejected: (message: string) => void
  }
  let {
    label,
    hint = '',
    testId,
    disabled = false,
    busy = false,
    multiple = false,
    shape = 'photo',
    format = 'photo',
    onFiles,
    onRejected,
  }: Props = $props()

  const FORMATS = {
    photo: {
      types: ['image/jpeg', 'image/png', 'image/webp'],
      rejection: 'Выбери изображение JPEG, PNG или WebP.',
    },
    svg: { types: ['image/svg+xml'], rejection: 'Это не SVG. Выбери файл в формате SVG.' },
  }
  let isDragging = $state(false)
  let fileInput = $state<HTMLInputElement>()
  const isOff = $derived(disabled || busy)

  function takeFiles(list: FileList | null | undefined) {
    if (!list || isOff) return
    const files = Array.from(list).slice(0, multiple ? undefined : 1)
    const accepted = files.filter((file) => FORMATS[format].types.includes(file.type))
    if (accepted.length < files.length) onRejected(FORMATS[format].rejection)
    if (accepted.length) onFiles(accepted)
  }
</script>

{#snippet input()}
  <input
    bind:this={fileInput}
    data-testid="{testId}-input"
    type="file"
    accept={FORMATS[format].types.join(',')}
    {multiple}
    disabled={isOff}
    hidden={shape === 'button'}
    aria-label={label}
    onchange={(event) => {
      takeFiles(event.currentTarget.files)
      event.currentTarget.value = ''
    }}
  />
{/snippet}

<svelte:element
  this={shape === 'button' ? 'div' : 'label'}
  role={shape === 'button' ? 'group' : undefined}
  class={shape === 'button' ? 'image-drop-button' : 'image-drop-tile'}
  class:is-disabled={isOff}
  class:is-dragging={isDragging}
  data-shape={shape}
  data-testid={testId}
  ondragover={(event: DragEvent) => {
    // Always prevent the default, or the browser opens the dropped file and leaves the editor
    event.preventDefault()
    if (!isOff) isDragging = true
  }}
  ondragleave={() => (isDragging = false)}
  ondrop={(event: DragEvent) => {
    event.preventDefault()
    isDragging = false
    takeFiles(event.dataTransfer?.files)
  }}
>
  {@render input()}
  {#if shape === 'button'}
    <SecondaryButton wide disabled={isOff} onclick={() => fileInput?.click()}>
      <Icon name={busy ? 'spinner' : 'plus'} />{busy ? 'Загрузка…' : label}
    </SecondaryButton>
  {:else}
    <Icon name={busy ? 'spinner' : 'plus'} />
    {busy ? 'Загрузка…' : label}
    {#if hint}<small>{hint}</small>{/if}
  {/if}
</svelte:element>

<style>
  .image-drop-tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    aspect-ratio: 156 / 100;
    padding: 8px;
    background: repeating-linear-gradient(135deg, var(--bg) 0 6px, var(--surface-disabled) 6px 12px);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-align: center;
    text-transform: uppercase;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    small {
      color: var(--text-muted);
      font: 400 12px/1.3 var(--font-text);
      letter-spacing: 0;
      text-transform: none;
    }

    :global(.icon) {
      width: 22px;
      height: 22px;
    }

    input {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
    }

    input:disabled {
      cursor: default;
    }
  }

  .image-drop-tile[data-shape='map'] {
    aspect-ratio: 16 / 10;
  }

  .image-drop-tile[data-shape='row'] {
    flex-flow: row wrap;
    aspect-ratio: auto;
    min-height: 44px;
    gap: 4px 8px;
    padding: 8px 12px;
    font: 400 13px/1.3 var(--font-text);
    letter-spacing: 0;
    text-transform: none;

    :global(.icon) {
      width: 16px;
      height: 16px;
    }
  }

  .image-drop-button {
    min-width: 0;
    border-radius: var(--radius-s);
  }

  .image-drop-button.is-dragging {
    box-shadow:
      0 0 0 1px var(--cyan),
      0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
  }

  .image-drop-tile.is-disabled {
    color: var(--text-faint);
    cursor: default;
  }

  .image-drop-tile:focus-within,
  .image-drop-tile.is-dragging {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    color: var(--text-strong);
  }

  @media (hover: hover) {
    .image-drop-tile:hover:not(.is-disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

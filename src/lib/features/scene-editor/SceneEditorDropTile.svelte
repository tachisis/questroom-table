<script lang="ts">
  // Dashed tile that takes images by click or drag-and-drop and hands them to the form one by one
  import SceneEditorIcon from './SceneEditorIcon.svelte'

  interface Props {
    label: string
    hint: string
    testId: string
    disabled?: boolean
    busy?: boolean
    multiple?: boolean
    wide?: boolean
    onFiles: (files: File[]) => void
    onRejected: (message: string) => void
  }
  let {
    label,
    hint,
    testId,
    disabled = false,
    busy = false,
    multiple = false,
    wide = false,
    onFiles,
    onRejected,
  }: Props = $props()

  const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
  let isDragging = $state(false)
  const isOff = $derived(disabled || busy)

  function takeFiles(list: FileList | null | undefined) {
    if (!list || isOff) return
    const files = Array.from(list).slice(0, multiple ? undefined : 1)
    const accepted = files.filter((file) => ACCEPTED_TYPES.includes(file.type))
    if (accepted.length < files.length) onRejected('Выбери изображение JPEG, PNG или WebP.')
    if (accepted.length) onFiles(accepted)
  }
</script>

<label
  class="scene-editor-dashed-tile scene-editor-drop-tile"
  class:is-disabled={isOff}
  class:is-dragging={isDragging}
  class:is-wide={wide}
  data-testid={testId}
  ondragover={(event) => {
    // Always prevent the default, or the browser opens the dropped file and leaves the editor
    event.preventDefault()
    if (!isOff) isDragging = true
  }}
  ondragleave={() => (isDragging = false)}
  ondrop={(event) => {
    event.preventDefault()
    isDragging = false
    takeFiles(event.dataTransfer?.files)
  }}
>
  <input
    data-testid="{testId}-input"
    type="file"
    accept={ACCEPTED_TYPES.join(',')}
    {multiple}
    disabled={isOff}
    aria-label={label}
    onchange={(event) => {
      takeFiles(event.currentTarget.files)
      event.currentTarget.value = ''
    }}
  />
  <SceneEditorIcon name={busy ? 'spinner' : 'plus'} />
  {busy ? 'Загрузка…' : label}
  <small>{hint}</small>
</label>

<style>
  .scene-editor-drop-tile {
    aspect-ratio: 156 / 100;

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

  .scene-editor-drop-tile.is-wide {
    aspect-ratio: 16 / 10;
  }

  .scene-editor-drop-tile:focus-within,
  .scene-editor-drop-tile.is-dragging {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    color: var(--text-strong);
  }
</style>

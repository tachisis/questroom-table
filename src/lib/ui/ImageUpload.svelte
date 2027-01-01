<!--
@component
One picture: preview, drag and drop, choosing and removing. The parent uploads and saves the file.

**Use for:** the single picture of a record, such as a portrait.

**Not for:** adding several files or a tile among thumbnails (ImageDropTile); showing a portrait only (CharacterPortrait).
-->

<script lang="ts">
  import IconButton from './IconButton.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  interface Props {
    label: string
    /** Limits or why the upload is off; empty when there is nothing to explain */
    helperText?: string
    testId?: string
    imageSrc?: string | null
    imageAlt?: string
    hasImage?: boolean
    aspectRatio?: string
    width?: string
    disabled?: boolean
    isLoading?: boolean
    errorMessage?: string
    file?: File | null
    onFileSelect: (file: File) => void
    onRemove?: () => void
  }

  let {
    label,
    helperText = '',
    testId = 'image-upload',
    imageSrc = null,
    imageAlt = label,
    hasImage = false,
    aspectRatio = '16 / 9',
    width = '100%',
    disabled = false,
    isLoading = false,
    errorMessage = '',
    file = $bindable<File | null>(null),
    onFileSelect,
    onRemove,
  }: Props = $props()

  let isDragging = $state(false)
  let localErrorMessage = $state('')
  let localPreview = $state<string | null>(null)
  let input = $state<HTMLInputElement>()
  const hasPicture = $derived(!!localPreview || !!imageSrc || hasImage)
  const selectText = $derived(hasPicture ? 'Заменить' : 'Выбрать')
  const inputId = $props.id()
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`

  $effect(() => {
    if (!file) {
      localPreview = null
      return
    }

    const previewUrl = URL.createObjectURL(file)
    localPreview = previewUrl
    return () => URL.revokeObjectURL(previewUrl)
  })

  function selectFile(selectedFile?: File) {
    if (!selectedFile || disabled || isLoading) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedFile.type)) {
      localErrorMessage = 'Выбери изображение JPEG, PNG или WebP.'
      return
    }
    localErrorMessage = ''
    file = selectedFile
    onFileSelect(selectedFile)
  }

  function handleInputChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    selectFile(input.files?.[0])
    input.value = ''
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    isDragging = false
    selectFile(event.dataTransfer?.files[0])
  }
</script>

<section
  class="image-upload"
  class:is-disabled={disabled}
  class:is-error={!!errorMessage || !!localErrorMessage}
  data-testid={testId}
  style:--image-upload-width={width}
>
  <div
    class="image-upload-preview"
    class:is-dragging={isDragging}
    role="group"
    aria-label="Область загрузки изображения"
    style:--image-upload-aspect-ratio={aspectRatio}
    ondragover={(event) => {
      if (disabled || isLoading) return
      event.preventDefault()
      isDragging = true
    }}
    ondragleave={() => (isDragging = false)}
    ondrop={handleDrop}
  >
    {#if localPreview || imageSrc}
      <img src={localPreview ?? imageSrc ?? ''} alt={imageAlt} class="image-upload-image" />
      {#if isLoading}
        <span class="image-upload-loading" role="status">Обрабатываем и загружаем…</span>
      {/if}
    {:else if hasImage}
      <span class="image-upload-helper">Загружаем превью…</span>
    {:else}
      <span class="image-upload-mark" aria-hidden="true">▧</span>
      <span class="image-upload-label">{label}</span>
      {#if helperText}<span class="image-upload-helper">{helperText}</span>{/if}
    {/if}
  </div>

  <div class="image-upload-actions">
    <input
      bind:this={input}
      type="file"
      hidden
      data-testid={`${testId}-input`}
      accept="image/jpeg,image/png,image/webp"
      disabled={disabled || isLoading}
      onchange={handleInputChange}
      aria-label={label}
    />
    <SecondaryButton
      aria-label={`${selectText}: ${label}`}
      aria-describedby={errorMessage || localErrorMessage ? errorId : helperId}
      data-testid={`${testId}-select`}
      disabled={disabled || isLoading}
      onclick={() => input?.click()}
    >
      {selectText}
    </SecondaryButton>
    {#if hasPicture && (file || onRemove)}
      <IconButton
        icon="trash"
        tone="danger"
        label={`Удалить: ${label}`}
        data-testid={`${testId}-remove`}
        disabled={disabled || isLoading}
        onclick={() => {
          if (file) file = null
          else onRemove?.()
        }}
      />
    {/if}
  </div>
  <p
    id={errorMessage || localErrorMessage ? errorId : helperId}
    class="image-upload-message"
    data-testid={`${testId}-message`}
    data-status={errorMessage || localErrorMessage ? 'error' : 'hint'}
    aria-live="polite"
  >
    {errorMessage || localErrorMessage || helperText}
  </p>
</section>

<style>
  .image-upload {
    display: grid;
    gap: 8px;
    min-width: 0;
    width: var(--image-upload-width);
    max-width: 100%;

    &.is-error {
      .image-upload-preview {
        border-color: var(--red);
      }

      .image-upload-message {
        color: var(--red-text);
      }
    }

    &.is-disabled {
      opacity: 0.55;
    }
  }

  .image-upload-preview {
    position: relative;
    min-height: 104px;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 7px;
    overflow: hidden;
    aspect-ratio: var(--image-upload-aspect-ratio);
    border: 1px dashed color-mix(in srgb, var(--cyan) 32%, var(--line));
    background: color-mix(in srgb, var(--surface-input) 62%, transparent);
    color: var(--text-muted);
  }

  .image-upload-preview.is-dragging {
    border-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan-deep) 24%, var(--surface-input));
  }

  .image-upload-image {
    position: absolute;
    width: 100%;
    height: 100%;
    inset: 0;
    object-fit: cover;
  }

  .image-upload-mark {
    color: var(--cyan-text);
    font: 400 20px/1 var(--font-text);
  }

  .image-upload-label {
    color: var(--text-2);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .image-upload-helper,
  .image-upload-message {
    margin: 0;
    color: var(--text-faint);
    font: 400 11px/1.3 var(--font-text);
    text-align: center;
  }

  .image-upload-loading {
    position: absolute;
    z-index: 1;
    inset: auto 8px 8px;
    padding: 6px;
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    color: var(--cyan-text);
    font: 500 10px/1.2 var(--font-mono);
    text-align: center;
  }

  .image-upload-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
</style>

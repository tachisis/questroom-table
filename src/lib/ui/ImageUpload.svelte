<script lang="ts">
  interface Props {
    label: string
    helperText: string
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
    helperText,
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
      <span class="image-upload-helper">{helperText}</span>
    {/if}
  </div>

  <div class="image-upload-actions">
    <label
      class="image-upload-select"
      for={inputId}
      aria-describedby={errorMessage || localErrorMessage ? errorId : helperId}
    >
      {localPreview || imageSrc || hasImage ? 'Заменить изображение' : 'Выбрать изображение'}
      <input
        id={inputId}
        class="image-upload-input"
        data-testid={`${testId}-input`}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || isLoading}
        onchange={handleInputChange}
        aria-label={label}
      />
    </label>
    {#if (localPreview || imageSrc || hasImage) && (file || onRemove)}
      <button
        class="image-upload-remove"
        type="button"
        disabled={disabled || isLoading}
        onclick={() => {
          if (file) file = null
          else onRemove?.()
        }}
      >
        Удалить
      </button>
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
    gap: 8px;
  }

  .image-upload-select,
  .image-upload-remove {
    min-height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 10px;
    border: 1px solid var(--line);
    background: var(--surface-input);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1.2 var(--font-text);
  }

  .image-upload-select:focus-within,
  .image-upload-remove:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .image-upload-input {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .image-upload-remove {
    border-color: color-mix(in srgb, var(--red) 34%, var(--line));
    color: var(--red-text);
  }

  .image-upload-select:disabled,
  .image-upload-remove:disabled {
    cursor: not-allowed;
  }

  @media (hover: hover) {
    .image-upload-select:not(:disabled):hover,
    .image-upload-remove:not(:disabled):hover {
      border-color: var(--cyan-deep);
      color: var(--text-strong);
    }
  }
</style>

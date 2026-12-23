<script lang="ts">
  // The background of a location or the picture of an article. Saved at once, apart from the texts of the form.
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { prepareImage } from '../scene-editor/image-processing.ts'
  import { describeError, OLD_FILE_WARNING } from './describe-error.ts'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    label: string
    // «Загрузить фон», «Убрать фон»
    uploadLabel: string
    removeLabel: string
    hasImage: boolean
    url: string | null
    // Another save of the form is running
    disabled: boolean
    busy: boolean
    error?: string
    // file is null to remove the picture. Resolves to false when the old file was not removed from Storage.
    onreplace: (file: File | null) => Promise<boolean>
    onzoom: () => void
  }

  let {
    label,
    uploadLabel,
    removeLabel,
    hasImage,
    url,
    disabled,
    busy = $bindable(),
    error = $bindable(''),
    onreplace,
    onzoom,
  }: Props = $props()

  const LIMITS = { maxBytes: 71_680, maxDimension: 1700 }
  let input = $state<HTMLInputElement>()

  async function replaceImage(file: File | null) {
    if (busy || disabled) return
    busy = true
    error = ''
    try {
      const isClean = await onreplace(file && (await prepareImage(file, LIMITS)))
      if (!isClean) error = OLD_FILE_WARNING
    } catch (cause) {
      error = describeError(cause)
    } finally {
      busy = false
    }
  }
</script>

<div class="materials-field" data-testid="materials-image-field">
  <FieldLabel as="p"><span>{label}</span><span>сохраняется сразу</span></FieldLabel>
  {#if hasImage}
    <div class="materials-image-field">
      <MaterialsShot {url} label="{label}: открыть крупно" onclick={onzoom} />
      <div>
        <input
          class="materials-visually-hidden"
          data-testid="materials-image-replace-input"
          type="file"
          tabindex="-1"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Заменить изображение"
          bind:this={input}
          onchange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void replaceImage(file)
          }}
        />
        <SecondaryButton disabled={busy || disabled} onclick={() => input?.click()}>
          {busy ? 'Загрузка…' : 'Заменить'}
        </SecondaryButton>
        <SecondaryButton
          tone="danger"
          data-testid="materials-image-remove"
          disabled={busy || disabled}
          onclick={() => void replaceImage(null)}
        >
          {removeLabel}
        </SecondaryButton>
      </div>
    </div>
  {:else}
    <ImageDropTile
      shape="row"
      label={uploadLabel}
      hint="JPEG, PNG или WebP"
      testId="materials-image-upload"
      {disabled}
      {busy}
      onFiles={([file]) => void replaceImage(file)}
      onRejected={(message) => (error = message)}
    />
  {/if}
  {#if error}<StatusMessage data-testid="materials-image-error" tone="error" icon="alert" role="alert">
      {error}
    </StatusMessage>{/if}
</div>

<style>
  .materials-image-field {
    display: grid;
    grid-template-columns: 144px minmax(0, 1fr);
    align-items: center;
    gap: 12px;

    > div {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  }
</style>

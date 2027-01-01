<script lang="ts">
  // The picture of an article. Saved at once, apart from the texts of the form.
  import HiddenFileInput from '../../ui/HiddenFileInput.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { prepareImage } from '../scene-editor/image-processing.ts'
  import { describeError, OLD_FILE_WARNING } from './describe-error.ts'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    label: string
    // «Загрузить картинку», «Убрать картинку»
    uploadLabel: string
    removeLabel: string
    hasImage: boolean
    url: string | null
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
    busy = $bindable(),
    error = $bindable(''),
    onreplace,
    onzoom,
  }: Props = $props()

  const LIMITS = { maxBytes: 71_680, maxDimension: 1700 }
  let input = $state<HiddenFileInput>()

  async function replaceImage(file: File | null) {
    if (busy) return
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
        <HiddenFileInput
          bind:this={input}
          label="Заменить изображение"
          data-testid="materials-image-replace-input"
          onfiles={([file]) => void replaceImage(file)}
        />
        <SecondaryButton disabled={busy} onclick={() => input?.open()}>
          {busy ? 'Загрузка…' : 'Заменить'}
        </SecondaryButton>
        <SecondaryButton
          tone="danger"
          data-testid="materials-image-remove"
          disabled={busy}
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

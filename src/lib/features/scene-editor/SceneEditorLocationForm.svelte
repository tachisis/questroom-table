<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import Icon from '../../ui/Icon.svelte'
  import type { MapItem } from './types.ts'

  interface Props {
    title: string
    isPersisted: boolean
    usageLine: string
    titleError: boolean
    liveSceneTitle: string
    isInMaterials: boolean
    maps: MapItem[]
    imageBusy: boolean
    imageError: string
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onMapFiles: (files: File[]) => void
    onUploadRejected: (message: string) => void
    onSaveMapLabel: (mapId: string, label: string) => Promise<void>
    onMoveMap: (mapId: string, direction: -1 | 1) => void
    onDeleteMap: (mapId: string) => void
    // null for a new map
    onDrawMap: (mapId: string | null) => void
    onReturnToMaterials: () => void
  }
  let {
    title = $bindable(''),
    isPersisted,
    usageLine,
    titleError,
    liveSceneTitle,
    isInMaterials,
    maps,
    imageBusy,
    imageError,
    onFieldInput,
    onFieldBlur,
    onMapFiles,
    onUploadRejected,
    onSaveMapLabel,
    onMoveMap,
    onDeleteMap,
    onDrawMap,
    onReturnToMaterials,
  }: Props = $props()
</script>

<div class="scene-editor-head is-single">
  <label class="scene-editor-field">
    <FieldLabel><span>Название локации</span><span>{usageLine}</span></FieldLabel>
    <TextInput
      variant="title"
      error={titleError}
      data-testid="scene-editor-title-input"
      bind:value={title}
      placeholder="Например, «Старая башня»"
      oninput={onFieldInput}
      onblur={onFieldBlur}
    />
  </label>
</div>

{#if !isInMaterials}
  <NoticeBox tone="info" data-testid="scene-editor-not-in-materials">
    Локации нет в «Материалах». Она вернётся туда скрытой от игроков.
    {#snippet actions()}
      <SecondaryButton
        data-testid="scene-editor-return-to-materials"
        disabled={imageBusy}
        onclick={onReturnToMaterials}
      >
        Вернуть в материалы
      </SecondaryButton>
    {/snippet}
  </NoticeBox>
{/if}

{#if liveSceneTitle}
  <NoticeBox icon="lock" data-testid="scene-editor-live-lock">
    Локация в активной сцене «{liveSceneTitle}». Подписи, порядок и удаление карт закрыты, пока сцена не завершится.
    Новую карту добавить можно.
  </NoticeBox>
{/if}

<section class="scene-editor-block" aria-labelledby="scene-editor-location-maps-title">
  <div class="scene-editor-block-heading">
    <BlockTitle as="h3" id="scene-editor-location-maps-title">Карты локации</BlockTitle>
    <FieldLabel><span>{maps.length} · номер = порядок</span></FieldLabel>
  </div>
  <div class="scene-editor-location-form-cards">
    {#each maps as map, index (map.id)}
      <div class="scene-editor-location-form-card" data-testid="scene-editor-map" data-map-id={map.id}>
        <div class="scene-editor-location-form-art">
          {#if map.previewUrl}
            <img src={map.previewUrl} alt={map.label} />
          {:else}
            <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
          {/if}
          <span class="scene-editor-location-form-tag">{map.number} · <span>{map.label}</span></span>
        </div>
        <div class="scene-editor-location-form-row">
          <label class="scene-editor-visually-hidden" for="scene-editor-map-label-{map.id}">
            Подпись карты {map.number}
          </label>
          <TextInput
            size="small"
            id="scene-editor-map-label-{map.id}"
            data-testid="scene-editor-map-label"
            value={map.label}
            title={map.canEdit ? '' : map.editReason}
            disabled={!map.canEdit}
            onkeydown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            onblur={async (event) => {
              const input = event.currentTarget
              await onSaveMapLabel(map.id, input.value)
              // A rejected or trimmed label leaves the stored value unchanged, so Svelte would not reset the field
              if (document.activeElement !== input) input.value = map.label
            }}
          />
          <button
            class="scene-editor-tool is-plain"
            data-testid="scene-editor-map-move-up"
            type="button"
            aria-label="Раньше: {map.label}"
            title={map.canEdit ? 'Поставить раньше' : map.editReason}
            disabled={!map.canEdit || index === 0 || !maps[index - 1].canEdit}
            onclick={() => onMoveMap(map.id, -1)}
          >
            <Icon name="left" />
          </button>
          <button
            class="scene-editor-tool is-plain"
            data-testid="scene-editor-map-move-down"
            type="button"
            aria-label="Позже: {map.label}"
            title={map.canEdit ? 'Поставить позже' : map.editReason}
            disabled={!map.canEdit || index === maps.length - 1 || !maps[index + 1].canEdit}
            onclick={() => onMoveMap(map.id, 1)}
          >
            <Icon name="right" />
          </button>
          {#if map.isDrawn}
            <button
              class="scene-editor-tool is-plain"
              data-testid="scene-editor-map-draw"
              type="button"
              aria-label="Изменить рисунок: {map.label}"
              title={map.canEdit ? 'Изменить рисунок' : map.editReason}
              disabled={!map.canEdit || imageBusy}
              onclick={() => onDrawMap(map.id)}
            >
              <Icon name="edit" />
            </button>
          {/if}
          <button
            class="scene-editor-tool"
            data-testid="scene-editor-map-delete"
            type="button"
            aria-label="Удалить карту: {map.label}"
            title={map.canDelete ? 'Удалить карту' : map.deleteReason}
            disabled={!map.canDelete || imageBusy}
            onclick={() => onDeleteMap(map.id)}
          >
            <Icon name="trash" />
          </button>
        </div>
        {#if map.meta}<p class="scene-editor-location-form-meta">{map.meta}</p>{/if}
      </div>
    {/each}
    <div class="scene-editor-location-form-card">
      <ImageDropTile
        label="Загрузить карту"
        hint={isPersisted ? 'JPEG, PNG или WebP. Сожмём до 1700 px и 70 КБ' : 'после сохранения локации'}
        testId="scene-editor-map-upload"
        shape="map"
        multiple
        disabled={!isPersisted}
        busy={imageBusy}
        onFiles={onMapFiles}
        onRejected={onUploadRejected}
      />
      <SecondaryButton
        wide
        data-testid="scene-editor-map-draw-new"
        disabled={!isPersisted || imageBusy}
        onclick={() => onDrawMap(null)}
      >
        <Icon name="edit" />Нарисовать карту
      </SecondaryButton>
    </div>
  </div>
  {#if imageError}
    <StatusMessage tone="error" data-testid="scene-editor-map-upload-message" data-status="error" role="alert">
      {imageError}
    </StatusMessage>
  {/if}
</section>

<style>
  .scene-editor-location-form-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 12px;
  }

  .scene-editor-location-form-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .scene-editor-location-form-art {
    position: relative;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background:
      linear-gradient(color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      linear-gradient(90deg, color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      var(--bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .scene-editor-location-form-tag {
    position: absolute;
    top: 8px;
    left: 8px;
    max-width: calc(100% - 16px);
    overflow: hidden;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;

    span {
      color: var(--cyan-text);
    }
  }

  .scene-editor-location-form-row {
    display: flex;
    align-items: center;
    gap: 4px;

    :global(.text-input) {
      flex: 1;
      min-width: 0;
    }
  }

  .scene-editor-location-form-meta {
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
</style>

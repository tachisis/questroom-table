<script lang="ts">
  // «Фото» in the form of a location: captions, order, access and removal, saved at once
  import type { LocationPhoto } from '../../repositories/location-photos.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import type { LocationPhotosDraft } from './location-photos-draft.svelte.ts'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    locationId: string
    photos: LocationPhoto[]
    draft: LocationPhotosDraft
    // A scene is on in this location: its photos cannot be deleted
    isLive: boolean
    assets: TableAssetUrls
    onzoom: (photoId: string) => void
  }
  let { locationId, photos, draft, isLive, assets, onzoom }: Props = $props()

  // The photo whose disabled bin was pressed
  let explainedId = $state<string | null>(null)
  const blockedReason = $derived(isLive ? 'Идёт сцена в этой локации. Удалить фото можно, когда сцена завершится.' : '')

  function removePhoto(photo: LocationPhoto) {
    explainedId = blockedReason ? photo.id : null
    if (!blockedReason) void draft.remove(photo)
  }
</script>

<div class="materials-field">
  <FieldLabel as="p"><span>Фото</span><span>есть во всех сценах локации</span></FieldLabel>
  {#each photos as photo, index (photo.id)}
    {@const name = photo.caption || `Фото ${index + 1}`}
    <div
      class="materials-form-picture"
      data-testid="materials-form-photo"
      data-photo-id={photo.id}
      data-open={photo.is_open_to_players}
    >
      <MaterialsShot
        url={assets.url('location-photos', photo.storage_path)}
        label="Открыть фото крупно: {name}"
        concealed={!photo.is_open_to_players}
        onclick={() => onzoom(photo.id)}
      />
      <TextInput
        size="small"
        aria-label="Подпись фото {index + 1}"
        placeholder="Подпись"
        data-testid="materials-photo-caption"
        bind:value={() => draft.caption(photo), (text) => draft.typeCaption(photo, text)}
        onkeydown={(event) => {
          // Enter saves this caption, not the whole form
          if (event.key !== 'Enter') return
          event.preventDefault()
          event.currentTarget.blur()
        }}
        onblur={() => void draft.saveCaption(photo)}
      />
      <div class="materials-form-picture-actions">
        <IconButton
          icon="up"
          label="Выше: {name}"
          data-testid="materials-photo-up"
          disabled={draft.isLocked || index === 0}
          onclick={() => void draft.move(photo, -1)}
        />
        <IconButton
          icon="down"
          label="Ниже: {name}"
          data-testid="materials-photo-down"
          disabled={draft.isLocked || index === photos.length - 1}
          onclick={() => void draft.move(photo, 1)}
        />
        <IconButton
          icon={photo.is_open_to_players ? 'eye' : 'eye-off'}
          lit={photo.is_open_to_players}
          label="{photo.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {name}"
          data-testid="materials-photo-access"
          disabled={draft.isLocked}
          onclick={() => void draft.setOpen(photo, !photo.is_open_to_players)}
        />
        <IconButton
          icon="trash"
          tone="danger"
          label="Удалить фото: {name}"
          title={blockedReason || 'Удалить фото'}
          data-testid="materials-photo-delete"
          aria-disabled={!!blockedReason}
          disabled={draft.isLocked}
          onclick={() => removePhoto(photo)}
        />
      </div>
      {#if explainedId === photo.id && blockedReason}
        <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-photo-reason">
          {blockedReason}
        </StatusMessage>
      {/if}
    </div>
  {/each}
  <div class="materials-add-actions">
    <ImageDropTile
      shape="button"
      multiple
      label="Загрузить фото"
      testId="materials-photo-upload"
      busy={draft.isLocked}
      onFiles={(files) => void draft.upload(locationId, files)}
      onRejected={(message) => (draft.error = message)}
    />
  </div>
  <StatusMessage>
    Загруженное фото сначала видишь только ты. Чтобы открыть его игрокам, нажми глаз рядом с фото.
  </StatusMessage>
  {#if draft.error}
    <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-photo-error">
      {draft.error}
    </StatusMessage>
  {/if}
</div>

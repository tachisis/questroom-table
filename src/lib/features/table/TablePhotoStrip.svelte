<script lang="ts">
  // The strip of photos under the map: first those of the scene, then those of its location. Hidden photos reach only
  // the master and look dimmed there; the eye that opens or hides a photo and the mark of a location photo are for
  // the master as well.
  import HiddenFileInput from '../../ui/HiddenFileInput.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import HorizontalScroller from '../../ui/HorizontalScroller.svelte'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import type { TablePhoto } from '../../repositories/game-table.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'

  interface Props {
    photos: TablePhoto[]
    isMaster: boolean
    openPhotoId: string | null
    // The photo the master has put on every screen; marked for the master only
    shownPhotoId: string | null
    uploading: boolean
    offline?: boolean
    assets: TableAssetUrls
    onopen: (photoId: string) => void
    onaddphotos: (files: File[]) => void
  }

  let {
    photos,
    isMaster,
    openPhotoId,
    shownPhotoId,
    uploading,
    offline = false,
    assets,
    onopen,
    onaddphotos,
  }: Props = $props()
  let fileInput = $state<HiddenFileInput>()
</script>

<div class="photo-strip" data-testid="photo-strip">
  <FieldLabel as="p">
    <span>Фото · <b>{photos.length}</b></span>
  </FieldLabel>
  <HorizontalScroller>
    <div class="photo-strip-list" aria-label="Фото">
      {#each photos as photo, index (photo.id)}
        {@const url = assets.url(photo.bucket, photo.storage_path)}
        {@const caption = photo.caption || `Фото ${index + 1}`}
        {@const isMarked = isMaster && photo.source === 'location'}
        <div class="photo-strip-photo">
          <button
            type="button"
            class="photo-strip-item"
            class:is-open={photo.id === openPhotoId}
            class:is-hidden={photo.hidden}
            aria-label="Открыть фото: {caption}{isMarked ? ', фото локации' : ''}"
            aria-pressed={photo.id === openPhotoId}
            data-testid="photo-thumb"
            data-photo-id={photo.id}
            data-photo-source={isMaster ? photo.source : undefined}
            data-hidden={photo.hidden}
            onclick={() => onopen(photo.id)}
          >
            {#if url}<img src={url} alt="" />{/if}
            <span class="photo-strip-caption">{caption}</span>
            {#if isMaster && !photo.hidden && photo.id === shownPhotoId}
              <span class="photo-strip-shown" data-testid="photo-thumb-shown">
                <Icon name="screen" />
                {gameTable.activeScene?.scene.player_ids ? 'У участников' : 'У всех'}
              </span>
            {/if}
            {#if isMarked}
              <span
                class="photo-strip-location"
                title="Фото локации: есть во всех её сценах"
                data-testid="photo-thumb-location"
              >
                <Icon name="place" />
              </span>
            {/if}
          </button>
          {#if isMaster}
            <!-- Beside the thumbnail, not inside it: a press on the eye does not open the photo -->
            <span class="photo-strip-eye">
              <IconButton
                icon={photo.hidden ? 'eye-off' : 'eye'}
                label={photo.hidden ? `Скрыто. Показать игрокам: ${caption}` : `Скрыть от игроков: ${caption}`}
                caption={photo.hidden ? 'Скрыто' : undefined}
                lit={!photo.hidden}
                aria-pressed={!photo.hidden}
                disabled={offline}
                data-testid="photo-thumb-visibility"
                onclick={() => void gameTable.setPhotoHidden(photo.id, !photo.hidden)}
              />
            </span>
          {/if}
        </div>
      {:else}
        {#if !isMaster}
          <p class="photo-strip-empty">Фото пока нет.</p>
        {/if}
      {/each}
      {#if isMaster}
        <button
          type="button"
          class="photo-strip-add"
          disabled={uploading || offline}
          onclick={() => fileInput?.open()}
          data-testid="photo-add"
        >
          <Icon name="plus" />
          {uploading ? 'Загружаем…' : 'Добавить фото'}
        </button>
        <HiddenFileInput
          bind:this={fileInput}
          label="Добавить фото"
          multiple
          data-testid="photo-add-input"
          aria-hidden="true"
          onfiles={onaddphotos}
        />
      {/if}
    </div>
  </HorizontalScroller>
</div>

<style>
  .photo-strip {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .photo-strip-list {
    height: 106px;
    display: flex;
    gap: 8px;
    padding-bottom: 6px;
  }

  .photo-strip-photo {
    position: relative;
    flex: none;
  }

  .photo-strip-eye {
    position: absolute;
    top: 6px;
    left: 6px;
  }

  .photo-strip-item {
    position: relative;
    width: 156px;
    height: 100px;
    display: block;
    overflow: hidden;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--surface-disabled);
    cursor: pointer;
    outline: 1px solid color-mix(in srgb, var(--cyan) 30%, transparent);
    outline-offset: -1px;
    transition:
      box-shadow 0.2s,
      outline-color 0.2s;

    img {
      width: 100%;
      height: 100%;
      display: block;
      filter: saturate(0.8);
      object-fit: cover;
    }
  }

  /* outlines, not inset shadows: the image would cover an inset shadow */
  .photo-strip-item:focus-visible {
    box-shadow: 0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    outline-color: var(--cyan);
  }

  .photo-strip-item.is-open {
    box-shadow: 0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    outline: 2px solid var(--red);
    outline-offset: -2px;

    img {
      filter: none;
    }
  }

  .photo-strip-item.is-hidden {
    img {
      filter: grayscale(1);
      opacity: 0.3;
    }
  }

  .photo-strip-caption {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    overflow: hidden;
    padding: 16px 8px 8px;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 90%, transparent));
    color: var(--text);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-align: left;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .photo-strip-shown {
    position: absolute;
    top: 44px;
    left: 8px;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 2;
    }
  }

  .photo-strip-location {
    position: absolute;
    top: 8px;
    right: 8px;
    display: grid;
    padding: 4px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--cyan-text);

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 2;
    }
  }

  .photo-strip-empty {
    height: 100px;
    flex: 1;
    display: grid;
    place-items: center;
    margin: 0;
    background: color-mix(in srgb, var(--surface-disabled) 60%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .photo-strip-add {
    width: 156px;
    height: 100px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 0;
    border-radius: 0;
    background: repeating-linear-gradient(
      135deg,
      var(--surface-disabled) 0 6px,
      color-mix(in srgb, var(--surface-disabled) 70%, var(--line)) 6px 12px
    );
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    :global(.icon) {
      width: 22px;
      height: 22px;
      stroke-width: 1.6;
    }
  }

  .photo-strip-add:focus-visible {
    box-shadow:
      inset 0 0 0 1px var(--cyan),
      0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    color: var(--text-strong);
    outline: none;
  }

  .photo-strip-add:disabled {
    cursor: default;
    opacity: 0.6;
  }

  @media (hover: hover) {
    .photo-strip-item:hover:not(.is-open) {
      box-shadow: 0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      outline-color: var(--cyan);
    }

    .photo-strip-add:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

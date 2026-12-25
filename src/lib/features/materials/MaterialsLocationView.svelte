<script lang="ts">
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  // Sections keep their headings when they are empty, so that it is clear what a location can have
  import { setLocationPhotoOpen, type LocationPhoto } from '../../repositories/location-photos.ts'
  import {
    deleteLocation,
    setLocationMapOpen,
    type LocationMap,
    type LocationScene,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { editorPlace } from '../scene-editor/editor-place.svelte.ts'
  import { countLabel, SCENE_STATUS_LABELS } from '../scene-editor/format.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import RevealButton from '../../ui/RevealButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import MaterialsShot from './MaterialsShot.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    location: MaterialLocation
    isMaster: boolean
    assets: TableAssetUrls
    panel: MaterialsPanel
    // Those that use the location; empty for a player
    scenes: LocationScene[]
  }
  const FILES_LEFT_WARNING = 'Локация удалена, но часть файлов осталась в хранилище.'
  let { location, isMaster, assets, panel, scenes }: Props = $props()

  function toggleMap({ id, is_open_to_players: isOpen }: LocationMap) {
    void panel.apply(id, () => setLocationMapOpen(supabase, id, !isOpen))
  }

  function togglePhoto({ id, is_open_to_players: isOpen }: LocationPhoto) {
    void panel.apply(id, () => setLocationPhotoOpen(supabase, id, !isOpen))
  }

  const blockingScenes = $derived(scenes.filter((scene) => scene.status !== 'completed'))
  const deleteBlockedReason = $derived.by(() => {
    if (blockingScenes.some((scene) => scene.status === 'active')) {
      return 'В локации идёт сцена. Удалить локацию можно, когда сцена завершится.'
    }
    if (!blockingScenes.length) return ''
    const titles = blockingScenes.map((scene) => `«${scene.title}»`).join(', ')
    return `Локация стоит в готовых сценах: ${titles}. Сначала выбери в них другую локацию.`
  })

  function removeLocation() {
    const removed = location
    void panel.apply(removed.id, async () => {
      const filesRemoved = await deleteLocation(supabase, removed)
      editorPlace.locationDeleted(removed.id)
      if (!filesRemoved) panel.warnAfterForm(FILES_LEFT_WARNING)
    })
  }
</script>

<article
  class="materials-reading"
  aria-labelledby="materials-view-title"
  data-testid="materials-view"
  data-location-id={location.id}
>
  <div class="materials-scroll">
    <div class="materials-column">
      <h2 class="materials-heading" id="materials-view-title" tabindex="-1" data-testid="materials-view-title">
        {location.title}
      </h2>
      <section class="materials-field">
        <FieldLabel as="h3">Описание</FieldLabel>
        {#if location.description}
          <p class="materials-text materials-long-text" data-testid="materials-description">{location.description}</p>
        {:else}
          <p class="materials-void" data-testid="materials-description-empty">Описание пока не добавлено</p>
        {/if}
      </section>
      <section class="materials-field">
        <FieldLabel as="h3">Карты</FieldLabel>
        {#if location.maps.length}
          <div class="materials-view-maps">
            {#each location.maps as map (map.id)}
              <div data-testid="materials-map" data-map-id={map.id} data-open={map.is_open_to_players}>
                <MaterialsShot
                  url={assets.url('location-maps', map.storage_path)}
                  label="Открыть карту крупно: {map.label}"
                  concealed={isMaster && !map.is_open_to_players}
                  tag={isMaster && !map.is_open_to_players ? 'Скрыта от игроков' : undefined}
                  onclick={() => (panel.zoomed = map.id)}
                />
                <div class="materials-view-map-row">
                  <span>{map.label}</span>
                  {#if isMaster}
                    {#if isWindowTooSmall()}
                      <RevealButton
                        isOpen={map.is_open_to_players}
                        about={map.label}
                        busy={panel.isSaving(map.id)}
                        testId="materials-map-access"
                        onpress={() => toggleMap(map)}
                      />
                    {:else}
                      <IconButton
                        icon={map.is_open_to_players ? 'eye' : 'eye-off'}
                        lit={map.is_open_to_players}
                        label="{map.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {map.label}"
                        data-testid="materials-map-access"
                        aria-disabled={panel.isSaving(map.id)}
                        onclick={() => toggleMap(map)}
                      />
                    {/if}
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <p class="materials-void" data-testid="materials-maps-empty">Ни одной карты пока нет</p>
        {/if}
      </section>
      <section class="materials-field">
        <FieldLabel as="h3">Фото</FieldLabel>
        {#if location.photos.length}
          <div class="materials-view-maps">
            {#each location.photos as photo, index (photo.id)}
              {@const name = photo.caption || `Фото ${index + 1}`}
              <div data-testid="materials-photo" data-photo-id={photo.id} data-open={photo.is_open_to_players}>
                <MaterialsShot
                  url={assets.url('location-photos', photo.storage_path)}
                  label="Открыть фото крупно: {name}"
                  concealed={isMaster && !photo.is_open_to_players}
                  tag={isMaster && !photo.is_open_to_players ? 'Скрыто от игроков' : undefined}
                  onclick={() => (panel.zoomed = photo.id)}
                />
                <div class="materials-view-map-row">
                  <span>{photo.caption}</span>
                  {#if isMaster}
                    {#if isWindowTooSmall()}
                      <RevealButton
                        isOpen={photo.is_open_to_players}
                        about={name}
                        busy={panel.isSaving(photo.id)}
                        testId="materials-photo-access"
                        onpress={() => togglePhoto(photo)}
                      />
                    {:else}
                      <IconButton
                        icon={photo.is_open_to_players ? 'eye' : 'eye-off'}
                        lit={photo.is_open_to_players}
                        label="{photo.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {name}"
                        data-testid="materials-photo-access"
                        aria-disabled={panel.isSaving(photo.id)}
                        onclick={() => togglePhoto(photo)}
                      />
                    {/if}
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <p class="materials-void" data-testid="materials-photos-empty">Ни одного фото пока нет</p>
        {/if}
      </section>
      {#if isMaster}
        <section class="materials-field">
          <FieldLabel as="h3">
            <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
          </FieldLabel>
          {#if location.notes}
            <p class="materials-text materials-view-notes" data-testid="materials-notes">{location.notes}</p>
          {:else}
            <p class="materials-void" data-testid="materials-notes-empty">Заметок пока нет</p>
          {/if}
        </section>
        <section class="materials-field" data-testid="materials-scenes" data-count={scenes.length}>
          <FieldLabel as="h3">
            <span>Сцены</span>
            {#if scenes.length}<span>{countLabel(scenes.length, ['сцена', 'сцены', 'сцен'])}</span>{/if}
          </FieldLabel>
          {#if scenes.length}
            <ul class="materials-view-scenes">
              {#each scenes as scene (scene.id)}
                <li data-status={scene.status}>
                  <span>{scene.title}</span><i>{SCENE_STATUS_LABELS[scene.status]}</i>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="materials-void">Локация не задействована в сценах</p>
          {/if}
        </section>
      {/if}
    </div>
  </div>
  {#if isMaster && !isWindowTooSmall()}
    <footer class="materials-foot">
      <StatusMessage icon={deleteBlockedReason ? 'lock' : undefined} data-testid="materials-delete-note">
        {#if deleteBlockedReason}
          {deleteBlockedReason}
        {:else if scenes.length}
          Завершённые сцены с этой локацией нельзя будет восстановить.
        {:else}
          Удалится насовсем, вместе с картами и фото.
        {/if}
      </StatusMessage>
      <ConfirmButton
        label="Удалить локацию"
        data-testid="materials-delete"
        disabled={!!deleteBlockedReason || panel.isSaving(location.id)}
        onconfirm={removeLocation}
      />
    </footer>
  {/if}
</article>

<style>
  .materials-view-maps {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 16px;

    > div {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  }

  .materials-view-map-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 32px;

    > span {
      min-width: 0;
      overflow-wrap: anywhere;
    }
  }

  .materials-view-scenes {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
      padding: 8px 0;
      border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);
      color: var(--text);
    }

    span {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    i {
      flex: none;
      color: var(--text-muted);
      font: 400 12px/1.45 var(--font-mono);
    }

    [data-status='active'] i {
      color: var(--red-text);
    }
  }

  .materials-view-notes {
    padding: 14px 16px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    font: 400 14px/1.45 var(--font-text);
  }
</style>

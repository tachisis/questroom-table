<script lang="ts">
  // Sections keep their headings when they are empty, so that it is clear what a location can have
  import { setLocationPhotoOpen, type LocationPhoto } from '../../repositories/location-photos.ts'
  import {
    setLocationInMaterials,
    setLocationMapOpen,
    type LocationMap,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import MaterialsShot from './MaterialsShot.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    location: MaterialLocation
    isMaster: boolean
    assets: TableAssetUrls
    panel: MaterialsPanel
    notesSaved: boolean
  }
  let { location, isMaster, assets, panel, notesSaved }: Props = $props()

  function toggleMap({ id, is_open_to_players: isOpen }: LocationMap) {
    void panel.apply(id, () => setLocationMapOpen(supabase, id, !isOpen))
  }

  function togglePhoto({ id, is_open_to_players: isOpen }: LocationPhoto) {
    void panel.apply(id, () => setLocationPhotoOpen(supabase, id, !isOpen))
  }

  function removeLocation() {
    const { id } = location
    void panel.apply(id, () => setLocationInMaterials(supabase, id, false))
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
      <div class="materials-view-lead" class:has-background={location.backgroundPath !== null}>
        {#if location.backgroundPath}
          <MaterialsShot
            url={assets.url('location-backgrounds', location.backgroundPath)}
            label="Фон: открыть крупно"
            ratio="3 / 2"
            data-testid="materials-background"
            onclick={() => (panel.zoomed = 'background')}
          />
        {/if}
        <section class="materials-field">
          <FieldLabel as="h3">Описание</FieldLabel>
          {#if location.description}
            <p class="materials-text materials-long-text" data-testid="materials-description">{location.description}</p>
          {:else}
            <p class="materials-void" data-testid="materials-description-empty">Описание пока не добавлено</p>
          {/if}
        </section>
      </div>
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
                    <IconButton
                      icon={map.is_open_to_players ? 'eye' : 'eye-off'}
                      lit={map.is_open_to_players}
                      label="{map.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {map.label}"
                      data-testid="materials-map-access"
                      aria-disabled={panel.isSaving(map.id)}
                      onclick={() => toggleMap(map)}
                    />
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
                    <IconButton
                      icon={photo.is_open_to_players ? 'eye' : 'eye-off'}
                      lit={photo.is_open_to_players}
                      label="{photo.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {name}"
                      data-testid="materials-photo-access"
                      aria-disabled={panel.isSaving(photo.id)}
                      onclick={() => togglePhoto(photo)}
                    />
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
            <span>Заметки мастера</span><span class="materials-view-notes-state">
              <SavedMark visible={notesSaved} />
              <span class="materials-private"><Icon name="lock" />видишь только ты</span>
            </span>
          </FieldLabel>
          {#if location.notes}
            <p class="materials-text materials-view-notes" data-testid="materials-notes">{location.notes}</p>
          {:else}
            <p class="materials-void" data-testid="materials-notes-empty">Заметок пока нет</p>
          {/if}
        </section>
      {/if}
    </div>
  </div>
  {#if isMaster}
    <footer class="materials-foot">
      <StatusMessage>Убранную локацию можно вернуть в редакторе сцен.</StatusMessage>
      <ConfirmButton
        label="Убрать из материалов"
        question="Точно убрать?"
        data-testid="materials-remove"
        disabled={panel.isSaving(location.id)}
        onconfirm={removeLocation}
      />
    </footer>
  {/if}
</article>

<style>
  .materials-view-lead.has-background {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 24px;
  }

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

  .materials-view-notes-state {
    display: flex;
    gap: 12px;
  }

  .materials-view-notes {
    padding: 14px 16px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    font: 400 14px/1.45 var(--font-text);
  }
</style>

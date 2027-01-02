<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import Icon from '../../ui/Icon.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import MapTile from '../../ui/MapTile.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import type { NpcOption, PhotoItem } from './types.ts'

  interface Props {
    title: string
    completedAt: string
    // Whom the scene was for
    players: string
    locationTitle: string
    // The map as the snapshot saved it; null when the centre of the table was empty
    finalMap: { label: string; previewUrl: string | null } | null
    npcs: NpcOption[]
    photos: PhotoItem[]
    sceneLineText: string
    masterNotes: string
  }
  let { title, completedAt, players, locationTitle, finalMap, npcs, photos, sceneLineText, masterNotes }: Props =
    $props()

  const hiddenPhotos = $derived(photos.filter((photo) => photo.hidden).length)
</script>

<div class="scene-editor-head">
  <div class="scene-editor-field">
    <FieldLabel as="p">
      <span>Завершённая сцена · <b>{completedAt || '—'}</b></span><span>только чтение</span>
    </FieldLabel>
    <h2 class="scene-editor-entity-name" data-testid="scene-editor-history-title">{title}</h2>
    <FieldLabel as="p">
      <span data-testid="scene-editor-history-players">Кто играл · <b>{players}</b></span>
    </FieldLabel>
  </div>
</div>

<NoticeBox tone="info" icon="clock">
  Снимок на момент завершения. NPC, локацию и карты можно править дальше: сцена хранит свою копию. Фото локации, которые
  удалили, пропадают и отсюда.
</NoticeBox>

<div class="scene-editor-columns">
  <div class="scene-editor-column">
    <section class="scene-editor-block" aria-labelledby="scene-editor-history-map-title">
      <div class="scene-editor-block-heading">
        <BlockTitle as="h3" id="scene-editor-history-map-title">Финальная карта</BlockTitle>
        <FieldLabel>
          <span>{locationTitle} · <b>{finalMap?.label ?? 'без карты'}</b></span>
        </FieldLabel>
      </div>
      {#if finalMap}
        <div class="scene-editor-maps">
          <MapTile label={finalMap.label} url={finalMap.previewUrl} selected data-testid="scene-editor-history-map" />
        </div>
      {:else}
        <StatusMessage>Карты в конце сцены не было.</StatusMessage>
      {/if}
    </section>
    <section class="scene-editor-block" aria-labelledby="scene-editor-history-npc-title">
      <div class="scene-editor-block-heading">
        <BlockTitle as="h3" id="scene-editor-history-npc-title">NPC на столе</BlockTitle>
        <FieldLabel><span><b>{npcs.length}</b></span></FieldLabel>
      </div>
      {#if npcs.length}
        <PillList aria-label="NPC сцены">
          {#each npcs as npc (npc.id)}
            <Pill
              tone="selected"
              data-testid="scene-editor-history-npc"
              data-npc-id={npc.id}
              avatar={{ url: npc.portraitUrl, letter: npc.name.slice(0, 1) }}
            >
              {npc.name}
            </Pill>
          {/each}
        </PillList>
      {:else}
        <StatusMessage>NPC на столе не было.</StatusMessage>
      {/if}
    </section>
  </div>
  <section class="scene-editor-block is-fill" aria-labelledby="scene-editor-history-photo-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-history-photo-title">Фото</BlockTitle>
      <FieldLabel><span>{photos.length} · скрыто <b>{hiddenPhotos}</b></span></FieldLabel>
    </div>
    {#if photos.length}
      <div class="scene-editor-photos">
        {#each photos as photo (photo.id)}
          <div
            class="scene-editor-photo"
            class:is-hidden={photo.hidden}
            data-testid="scene-editor-photo"
            data-photo-id={photo.id}
            data-hidden={photo.hidden}
            data-of-location={photo.ofLocation}
          >
            {#if photo.previewUrl}
              <img src={photo.previewUrl} alt={photo.caption} />
            {:else}
              <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
            {/if}
            {#if photo.hidden}
              <span class="scene-editor-hidden-badge"><Icon name="eye-off" />Было скрыто</span>
            {/if}
            {#if photo.ofLocation}
              <span class="scene-editor-location-badge" title="Фото локации"><Icon name="place" /></span>
            {/if}
            {#if photo.caption}<p class="scene-editor-photo-caption">{photo.caption}</p>{/if}
          </div>
        {/each}
      </div>
    {:else}
      <StatusMessage>Фото в сцене не было.</StatusMessage>
    {/if}
  </section>
</div>

<div class="scene-editor-columns">
  <section class="scene-editor-block" aria-labelledby="scene-editor-history-line-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-history-line-title">Строка сцены</BlockTitle>
      <FieldLabel><span>последний текст</span></FieldLabel>
    </div>
    <p class="scene-editor-scene-line" data-testid="scene-editor-line-text">{sceneLineText || '—'}</p>
  </section>
  <section class="scene-editor-block" aria-labelledby="scene-editor-history-notes-title">
    <div class="scene-editor-block-heading">
      <BlockTitle as="h3" id="scene-editor-history-notes-title">Заметки мастера</BlockTitle>
      <FieldLabel>
        <span class="scene-editor-private"><Icon name="lock" />видишь только ты</span>
      </FieldLabel>
    </div>
    <p class="scene-editor-notes" data-testid="scene-editor-notes-text">{masterNotes || '—'}</p>
  </section>
</div>

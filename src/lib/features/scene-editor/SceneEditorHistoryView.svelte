<script lang="ts">
  import SceneEditorIcon from './SceneEditorIcon.svelte'
  import type { MapItem, NpcOption, PhotoItem } from './types.ts'

  interface Props {
    title: string
    completedAt: string
    locationTitle: string
    maps: MapItem[]
    selectedMapId: string
    npcs: NpcOption[]
    photos: PhotoItem[]
    sceneLineText: string
    masterNotes: string
  }
  let { title, completedAt, locationTitle, maps, selectedMapId, npcs, photos, sceneLineText, masterNotes }: Props =
    $props()

  const finalMap = $derived(maps.find((map) => map.id === selectedMapId) ?? null)
  const hiddenPhotos = $derived(photos.filter((photo) => photo.hidden).length)
</script>

<div class="scene-editor-head is-single">
  <div class="scene-editor-field">
    <p class="scene-editor-label">
      <span>Завершённая сцена · <b>{completedAt || '—'}</b></span><span>только чтение</span>
    </p>
    <h2 class="scene-editor-entity-name" data-testid="scene-editor-history-title">{title}</h2>
  </div>
</div>

<p class="scene-editor-notice is-info">
  <SceneEditorIcon name="clock" />
  <span>
    Снимок на момент завершения. Материалы сцены защищены от правок, чтобы её можно было восстановить как была.
  </span>
</p>

<div class="scene-editor-columns">
  <div class="scene-editor-column">
    <section class="scene-editor-block" aria-labelledby="scene-editor-history-map-title">
      <div class="scene-editor-block-heading">
        <h3 class="scene-editor-block-title" id="scene-editor-history-map-title">Финальная карта</h3>
        <span class="scene-editor-label">
          <span>{locationTitle} · <b>{finalMap?.label ?? 'без карты'}</b></span>
        </span>
      </div>
      {#if maps.length}
        <div class="scene-editor-maps">
          {#each maps as map (map.id)}
            <div class="scene-editor-map-tile" class:is-selected={map.id === selectedMapId}>
              {#if map.previewUrl}<img src={map.previewUrl} alt="" />{/if}
              <i>{map.number}</i><span>{map.label}</span>
            </div>
          {/each}
        </div>
      {:else}
        <p class="scene-editor-hint">У локации нет карт: центр стола был пуст.</p>
      {/if}
    </section>
    <section class="scene-editor-block" aria-labelledby="scene-editor-history-npc-title">
      <div class="scene-editor-block-heading">
        <h3 class="scene-editor-block-title" id="scene-editor-history-npc-title">NPC на столе</h3>
        <span class="scene-editor-label"><span><b>{npcs.length}</b></span></span>
      </div>
      {#if npcs.length}
        <ul class="scene-editor-pills" aria-label="NPC сцены">
          {#each npcs as npc (npc.id)}
            <li class="scene-editor-pill">
              <span class="scene-editor-avatar" aria-hidden="true">
                {#if npc.portraitUrl}<img src={npc.portraitUrl} alt="" />{:else}{npc.name.slice(0, 1)}{/if}
              </span>
              {npc.name}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="scene-editor-hint">NPC на столе не было.</p>
      {/if}
    </section>
  </div>
  <section class="scene-editor-block is-fill" aria-labelledby="scene-editor-history-photo-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-history-photo-title">Фото сцены</h3>
      <span class="scene-editor-label"><span>{photos.length} · скрыто <b>{hiddenPhotos}</b></span></span>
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
          >
            {#if photo.previewUrl}
              <img src={photo.previewUrl} alt={photo.caption} />
            {:else}
              <span class="scene-editor-photo-missing" aria-hidden="true">///</span>
            {/if}
            {#if photo.hidden}
              <span class="scene-editor-hidden-badge"><SceneEditorIcon name="eye-off" />Было скрыто</span>
            {/if}
            {#if photo.caption}<p class="scene-editor-photo-caption">{photo.caption}</p>{/if}
          </div>
        {/each}
      </div>
    {:else}
      <p class="scene-editor-hint">Фото в сцене не было.</p>
    {/if}
  </section>
</div>

<div class="scene-editor-columns">
  <section class="scene-editor-block" aria-labelledby="scene-editor-history-line-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-history-line-title">Строка сцены</h3>
      <span class="scene-editor-label"><span>последний текст</span></span>
    </div>
    <p class="scene-editor-scene-line" data-testid="scene-editor-line-text">{sceneLineText || '—'}</p>
  </section>
  <section class="scene-editor-block" aria-labelledby="scene-editor-history-notes-title">
    <div class="scene-editor-block-heading">
      <h3 class="scene-editor-block-title" id="scene-editor-history-notes-title">Заметки мастера</h3>
      <span class="scene-editor-label">
        <span class="scene-editor-private"><SceneEditorIcon name="lock" />видишь только ты</span>
      </span>
    </div>
    <p class="scene-editor-notes" data-testid="scene-editor-notes-text">{masterNotes || '—'}</p>
  </section>
</div>

<script lang="ts">
  // Texts save themselves; the maps and the photos do it at once (docs/autosave.md; docs/materials.md, section 6)
  import { untrack } from 'svelte'
  import { SvelteMap } from 'svelte/reactivity'
  import {
    addLocationMap,
    deleteLocationMap,
    removeOldAsset,
    reorderItems,
    saveLocation,
    setLocationMapOpen,
    updateLocationMap,
    type LocationMap,
    type LocationScene,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { supabase } from '../../supabase/client.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { MAP_IMAGE_LIMITS, prepareImage } from '../scene-editor/image-processing.ts'
  import MapEditor from '../map-editor/MapEditor.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { Autosave } from './autosave.svelte.ts'
  import { describeError, OLD_FILE_WARNING } from './describe-error.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import { LocationPhotosDraft } from './location-photos-draft.svelte.ts'
  import MaterialsPhotosField from './MaterialsPhotosField.svelte'
  import MaterialsSaveActions from './MaterialsSaveActions.svelte'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    // The texts the form starts with
    initial: MaterialLocation | undefined
    // The location as the server has it now; undefined until the first save
    location: MaterialLocation | undefined
    scenes: LocationScene[]
    guard: LeaveGuard
    assets: TableAssetUrls
    oncreated: (id: string) => void
    reload: () => Promise<void>
    onzoom: (key: string) => void
    onclose: () => void
  }
  let { initial, location, scenes, guard, assets, oncreated, reload, onzoom, onclose }: Props = $props()

  let id = $state(untrack(() => initial?.id ?? null))
  const texts = new Autosave({
    initial: untrack(() => ({
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      notes: initial?.notes ?? '',
    })),
    isNew: untrack(() => !initial),
    // The title also stands on the table during a scene
    isSeenByPlayers: (field) => field !== 'notes' && (!!location?.isOpen || (field === 'title' && !!activeScene)),
    normalize: (fields) => ({ ...fields, title: fields.title.trim() }),
    findMissing: ({ title }) => (title ? '' : 'Чтобы сохранить, добавь название.'),
    write: async (fields) => {
      const savedId = await saveLocation(supabase, id, fields)
      if (id) return
      id = savedId
      oncreated(savedId)
    },
    onsaved: () => reload(),
    describeError,
  })
  const isNew = texts.isNew
  const isTitleErased = $derived(!texts.isNew && !texts.draft.title.trim())
  // Changes of maps that wait or run. A label saved on blur must not disable the button that is being pressed:
  // the press goes into the queue.
  let mapChanges = $state(0)
  let mapsLocked = $state(false)
  let mapError = $state('')
  // Map labels that are being typed or were not saved, by map: a reread of the maps must not wipe them
  const editedLabels = new SvelteMap<string, string>()
  // The map whose disabled bin was pressed
  let explainedMapId = $state<string | null>(null)
  // The map in the map editor, 'new' for one that is not there yet
  let drawnMap = $state.raw<LocationMap | 'new' | null>(null)

  const maps = $derived(location?.maps ?? [])
  const mapsWithEditedLabel = $derived(maps.filter((map) => editedLabels.has(map.id)))
  const photosDraft = new LocationPhotosDraft(
    () => location?.photos ?? [],
    () => reload(),
  )
  const activeScene = $derived(scenes.find((scene) => scene.status === 'active' && scene.location_id === id))

  $effect(() =>
    guard.watch({
      isBusy: () => texts.saving || mapChanges > 0 || photosDraft.isBusy,
      isDirty: () => texts.isDirty || mapsWithEditedLabel.length > 0 || photosDraft.isDirty,
      errors: () => [texts.error, mapError, photosDraft.error],
      save: async () => {
        for (const map of mapsWithEditedLabel) if (!(await saveMapLabel(map))) return false
        if (!(await photosDraft.save())) return false
        return texts.save()
      },
      canSaveOnLeave: () => !texts.isDirty || texts.canSaveOnLeave,
      hasRefusedTexts: () => !!texts.error,
      discard: discardEdits,
    }),
  )

  function deleteBlockedReason(map: LocationMap): string {
    if (activeScene) return 'Идёт сцена в этой локации. Удалить карту можно, когда сцена завершится.'
    const ready = scenes.find((scene) => scene.status === 'ready' && scene.selected_map_id === map.id)
    return ready
      ? `Карта выбрана в готовой сцене «${ready.title}». Сначала выбери там другую карту или «Без карты».`
      : ''
  }

  function discardEdits() {
    texts.discard()
    editedLabels.clear()
    photosDraft.discard()
  }

  const storedLabel = (map: LocationMap) => location?.maps.find((item) => item.id === map.id)?.label ?? map.label

  // Changes of maps go one at a time; the list is read again after each, also after a failed one
  let mapQueue = Promise.resolve()
  // `settle` runs after the reread, while the form still counts as busy: leaving that waits must see its result
  async function changeMaps(
    change: () => Promise<unknown>,
    { lock = true, settle = () => {} }: { lock?: boolean; settle?: () => void } = {},
  ): Promise<boolean> {
    explainedMapId = null
    mapChanges += 1
    if (lock) mapsLocked = true
    let done = false
    mapQueue = mapQueue.then(async () => {
      try {
        await change()
        done = true
      } catch (cause) {
        mapError = describeError(cause)
      }
      await reload()
    })
    await mapQueue
    if (done) settle()
    mapChanges -= 1
    if (!mapChanges) mapsLocked = false
    return done
  }

  function uploadMaps(files: File[]) {
    mapError = ''
    void changeMaps(async () => {
      for (const file of files) {
        const known = location?.maps ?? []
        if (id) await addLocationMap(supabase, id, await prepareImage(file, MAP_IMAGE_LIMITS), known)
        await reload()
      }
    })
  }

  function moveMap(map: LocationMap, direction: -1 | 1) {
    mapError = ''
    void changeMaps(async () => {
      for (const changed of reorderItems(location?.maps ?? [], map.id, direction))
        await updateLocationMap(supabase, changed.id, { sort_order: changed.sort_order })
    })
  }

  // Resolves to false when the label is still not saved: the text stays in the field
  async function saveMapLabel(map: LocationMap): Promise<boolean> {
    const typed = editedLabels.get(map.id)
    if (typed === undefined) return true
    mapError = ''
    const label = typed.trim()
    if (label && label !== storedLabel(map)) {
      return changeMaps(() => updateLocationMap(supabase, map.id, { label }), {
        lock: false,
        settle: () => {
          // Not when the field was typed in again while the first text was being saved
          if (editedLabels.get(map.id) === typed) editedLabels.delete(map.id)
        },
      })
    }
    if (!label) mapError = 'Подпись карты не может быть пустой.'
    editedLabels.delete(map.id)
    return true
  }

  // The label may still be on its way to the server: the editor starts from the saved one
  async function openDrawnMap(map: LocationMap) {
    await mapQueue
    if (await saveMapLabel(map)) drawnMap = maps.find((item) => item.id === map.id) ?? null
  }

  function deleteMap(map: LocationMap) {
    if (deleteBlockedReason(map)) {
      explainedMapId = map.id
      return
    }
    mapError = ''
    void changeMaps(async () => {
      await deleteLocationMap(supabase, map.id)
      if (!(await removeOldAsset(supabase, 'location-maps', map.storage_path))) mapError = OLD_FILE_WARNING
    })
  }
</script>

<div
  class="materials-reading"
  role="group"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-location-id={id}
  {@attach texts.attach}
>
  <form class="materials-scroll" onsubmit={(event) => event.preventDefault()}>
    <div class="materials-column is-text">
      <BlockTitle id="materials-form-title">{isNew ? 'Новая локация' : 'Редактирование'}</BlockTitle>
      <label class="materials-field" data-field="title">
        <FieldLabel><span>Название</span><span>обязательно</span></FieldLabel>
        <TextInput
          variant="title"
          placeholder="Например, «Локация 1»"
          data-testid="materials-title-input"
          error={isTitleErased}
          bind:value={texts.draft.title}
        />
        {#if isTitleErased}
          <StatusMessage tone="error" role="alert">Без названия локация не сохраняется.</StatusMessage>
        {/if}
      </label>
      <label class="materials-field" data-field="description">
        <FieldLabel><span>Описание</span><span>не обязательно, увидят игроки</span></FieldLabel>
        <TextArea
          rows={4}
          placeholder="Что игроки знают об этом месте"
          data-testid="materials-description-input"
          bind:value={texts.draft.description}
        />
      </label>
      {#if !id}
        <div class="materials-field">
          <FieldLabel as="p">Карты и фото</FieldLabel>
          <StatusMessage icon="info">
            Появятся, как только локация сохранится: впиши название и нажми «Сохранить».
          </StatusMessage>
        </div>
      {:else if location}
        <div class="materials-field">
          <FieldLabel as="p"><span>Карты</span><span>не обязательно</span></FieldLabel>
          {#if activeScene}
            <NoticeBox icon="lock" data-testid="materials-live-lock">
              В локации идёт сцена «{activeScene.title}». Подписи, порядок и удаление карт закрыты, пока она не
              завершится. Остальное менять можно.
            </NoticeBox>
          {/if}
          {#each maps as map, index (map.id)}
            {@const blockedReason = deleteBlockedReason(map)}
            <div
              class="materials-form-picture"
              data-testid="materials-form-map"
              data-map-id={map.id}
              data-open={map.is_open_to_players}
            >
              <MaterialsShot
                url={assets.url('location-maps', map.storage_path)}
                label="Открыть карту крупно: {map.label}"
                concealed={!map.is_open_to_players}
                onclick={() => onzoom(map.id)}
              />
              <TextInput
                size="small"
                aria-label="Подпись карты {index + 1}"
                data-testid="materials-map-label"
                bind:value={() => editedLabels.get(map.id) ?? map.label, (text) => editedLabels.set(map.id, text)}
                disabled={!!activeScene}
                onkeydown={(event) => {
                  // Enter saves this label, not the whole form
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  event.currentTarget.blur()
                }}
                onblur={() => void saveMapLabel(map)}
              />
              <div class="materials-form-picture-actions">
                {#if map.is_drawn}
                  <IconButton
                    icon="edit"
                    label="Изменить рисунок: {map.label}"
                    data-testid="materials-map-draw"
                    disabled={!!activeScene || mapsLocked}
                    onclick={() => void openDrawnMap(map)}
                  />
                {/if}
                <IconButton
                  icon="up"
                  label="Выше: {map.label}"
                  data-testid="materials-map-up"
                  disabled={!!activeScene || mapsLocked || index === 0}
                  onclick={() => moveMap(map, -1)}
                />
                <IconButton
                  icon="down"
                  label="Ниже: {map.label}"
                  data-testid="materials-map-down"
                  disabled={!!activeScene || mapsLocked || index === maps.length - 1}
                  onclick={() => moveMap(map, 1)}
                />
                <IconButton
                  icon={map.is_open_to_players ? 'eye' : 'eye-off'}
                  lit={map.is_open_to_players}
                  label="{map.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {map.label}"
                  data-testid="materials-map-access"
                  disabled={mapsLocked}
                  onclick={() => {
                    mapError = ''
                    void changeMaps(() => setLocationMapOpen(supabase, map.id, !map.is_open_to_players))
                  }}
                />
                <IconButton
                  icon="trash"
                  tone="danger"
                  label="Удалить карту: {map.label}"
                  title={blockedReason || 'Удалить карту'}
                  data-testid="materials-map-delete"
                  aria-disabled={!!blockedReason}
                  disabled={mapsLocked}
                  onclick={() => deleteMap(map)}
                />
              </div>
              {#if explainedMapId === map.id && blockedReason}
                <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-map-reason">
                  {blockedReason}
                </StatusMessage>
              {/if}
            </div>
          {/each}
          <div class="materials-add-actions">
            <ImageDropTile
              shape="button"
              multiple
              label="Загрузить карту"
              testId="materials-map-upload"
              busy={mapsLocked}
              onFiles={uploadMaps}
              onRejected={(message) => (mapError = message)}
            />
            <SecondaryButton
              wide
              data-testid="materials-map-draw-new"
              disabled={mapsLocked}
              onclick={() => (drawnMap = 'new')}
            >
              <Icon name="edit" />Нарисовать карту
            </SecondaryButton>
          </div>
          <StatusMessage>
            Загруженную карту сначала видишь только ты. Чтобы открыть её игрокам, нажми глаз рядом с картой.
          </StatusMessage>
          {#if mapError}
            <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-map-error">
              {mapError}
            </StatusMessage>
          {/if}
        </div>
        <MaterialsPhotosField
          locationId={location.id}
          photos={location.photos}
          draft={photosDraft}
          isLive={!!activeScene}
          {assets}
          {onzoom}
        />
      {/if}
      <label class="materials-field" data-field="notes">
        <FieldLabel>
          <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
        </FieldLabel>
        <TextArea
          placeholder="Что здесь на самом деле происходит"
          data-testid="materials-notes-input"
          bind:value={texts.draft.notes}
        />
      </label>
    </div>
  </form>
  <footer class="materials-foot">
    <MaterialsSaveActions form={texts} name="materials" {onclose} />
  </footer>
</div>

{#if drawnMap && id}
  <MapEditor
    locationId={id}
    locationTitle={texts.saved.title}
    map={drawnMap === 'new' ? null : drawnMap}
    {maps}
    onsaved={() => void changeMaps(async () => {})}
    onclose={() => (drawnMap = null)}
  />
{/if}

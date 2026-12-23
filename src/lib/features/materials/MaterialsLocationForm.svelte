<script lang="ts">
  // Texts wait for «Сохранить»; the background and the maps are saved at once (docs/materials.md, section 6)
  import { untrack } from 'svelte'
  import {
    addLocationMap,
    deleteLocationMap,
    removeOldAsset,
    reorderMaps,
    replaceLocationBackground,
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
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { prepareImage } from '../scene-editor/image-processing.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { describeError, OLD_FILE_WARNING } from './describe-error.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsImageField from './MaterialsImageField.svelte'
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

  const MAP_LIMITS = { maxBytes: 71_680, maxDimension: 1700 }
  const start = untrack(() => ({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    notes: initial?.notes ?? '',
  }))
  let id = $state(untrack(() => initial?.id ?? null))
  const isNew = untrack(() => !initial)
  let saved = $state.raw(start)
  let draft = $state({ ...start })
  let titleMissing = $state(false)
  let saving = $state(false)
  let imageBusy = $state(false)
  let error = $state('')
  let justSaved = $state(false)
  let mapError = $state('')
  // The map whose disabled bin was pressed
  let explainedMapId = $state<string | null>(null)
  let titleField = $state<HTMLElement>()

  const isDirty = $derived(
    draft.title !== saved.title || draft.description !== saved.description || draft.notes !== saved.notes,
  )
  const maps = $derived(location?.maps ?? [])
  const activeScene = $derived(scenes.find((scene) => scene.status === 'active' && scene.location_id === id))

  $effect(() =>
    guard.watch({
      isBusy: () => saving || imageBusy,
      isDirty: () => isDirty,
      save: saveTexts,
      discard: () => (draft = { ...saved }),
    }),
  )

  function deleteBlockedReason(map: LocationMap): string {
    if (activeScene) return 'Идёт сцена в этой локации. Удалить карту можно, когда сцена завершится.'
    const ready = scenes.find((scene) => scene.selected_map_id === map.id)
    return ready
      ? `Карта выбрана в готовой сцене «${ready.title}». Сначала выбери там другую карту или «Без карты».`
      : ''
  }

  async function saveTexts(): Promise<boolean> {
    if (saving) return false
    justSaved = false
    error = ''
    titleMissing = !draft.title.trim()
    if (titleMissing) {
      titleField?.querySelector('input')?.focus()
      return false
    }
    saving = true
    const texts = { ...draft, title: draft.title.trim() }
    try {
      const savedId = await saveLocation(supabase, id, texts)
      saved = texts
      draft = { ...texts }
      if (!id) {
        id = savedId
        oncreated(savedId)
      }
      await reload()
      return true
    } catch (cause) {
      error = describeError(cause)
      return false
    } finally {
      saving = false
    }
  }

  async function submitForm(event: SubmitEvent) {
    event.preventDefault()
    const isFirstSave = !id
    if (!(await saveTexts())) return
    // Files need a saved location, so the form of a new one stays open for them
    if (isFirstSave) justSaved = true
    else onclose()
  }

  // Changes of maps go one at a time; the list is read again after each, also after a failed one
  let mapQueue = Promise.resolve()
  function changeMaps(change: () => Promise<unknown>) {
    mapError = ''
    explainedMapId = null
    mapQueue = mapQueue.then(async () => {
      imageBusy = true
      try {
        await change()
      } catch (cause) {
        mapError = describeError(cause)
      } finally {
        await reload()
        imageBusy = false
      }
    })
    return mapQueue
  }

  function uploadMaps(files: File[]) {
    void changeMaps(async () => {
      for (const file of files) {
        const known = location?.maps ?? []
        if (id) await addLocationMap(supabase, id, await prepareImage(file, MAP_LIMITS), known)
        await reload()
      }
    })
  }

  function moveMap(map: LocationMap, direction: -1 | 1) {
    void changeMaps(async () => {
      for (const changed of reorderMaps(location?.maps ?? [], map.id, direction))
        await updateLocationMap(supabase, changed.id, { sort_order: changed.sort_order })
    })
  }

  async function saveMapLabel(map: LocationMap, input: HTMLInputElement) {
    const label = input.value.trim()
    if (label && label !== map.label) await changeMaps(() => updateLocationMap(supabase, map.id, { label }))
    else if (!label) mapError = 'Подпись карты не может быть пустой.'
    // A refused or trimmed label leaves the stored value as it was, so Svelte would not reset the field
    if (document.activeElement !== input) input.value = location?.maps.find((item) => item.id === map.id)?.label ?? ''
  }

  function deleteMap(map: LocationMap) {
    if (deleteBlockedReason(map)) {
      explainedMapId = map.id
      return
    }
    void changeMaps(async () => {
      await deleteLocationMap(supabase, map.id)
      if (!(await removeOldAsset(supabase, 'location-maps', map.storage_path))) mapError = OLD_FILE_WARNING
    })
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-location-id={id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <BlockTitle id="materials-form-title">{isNew ? 'Новая локация' : 'Редактирование'}</BlockTitle>
    <IconButton icon="close" label="Закрыть" data-testid="materials-close" onclick={onclose} />
  </header>
  <form class="materials-scroll" id="materials-location-form" onsubmit={submitForm}>
    <label class="materials-field" bind:this={titleField}>
      <FieldLabel><span>Название</span><span>обязательно</span></FieldLabel>
      <TextInput
        variant="title"
        placeholder="Например, «Локация 1»"
        data-testid="materials-title-input"
        error={titleMissing}
        aria-invalid={titleMissing}
        bind:value={draft.title}
        oninput={() => (titleMissing = false)}
      />
      {#if titleMissing}
        <StatusMessage tone="error" role="alert">Без названия локацию не сохранить.</StatusMessage>
      {/if}
    </label>
    <label class="materials-field">
      <FieldLabel><span>Описание</span><span>увидят игроки, если открыть локацию</span></FieldLabel>
      <TextArea
        rows={4}
        placeholder="Что игроки знают об этом месте"
        data-testid="materials-description-input"
        bind:value={draft.description}
      />
    </label>
    {#if !id}
      <div class="materials-field">
        <FieldLabel as="p">Фон и карты</FieldLabel>
        <StatusMessage icon="info">Появятся после первого сохранения. Форма останется открытой.</StatusMessage>
      </div>
    {:else if location}
      <MaterialsImageField
        label="Фон"
        uploadLabel="Загрузить фон"
        removeLabel="Убрать фон"
        hasImage={location.backgroundPath !== null}
        url={assets.url('location-backgrounds', location.backgroundPath)}
        disabled={saving}
        bind:busy={imageBusy}
        onreplace={async (file) => {
          const isClean = await replaceLocationBackground(supabase, location.id, location.backgroundPath, file)
          await reload()
          return isClean
        }}
        onzoom={() => onzoom('background')}
      />
      <div class="materials-field">
        <FieldLabel as="p"><span>Карты</span><span>порядок как в редакторе сцен</span></FieldLabel>
        {#if activeScene}
          <NoticeBox icon="lock" data-testid="materials-live-lock">
            В локации идёт сцена «{activeScene.title}». Подписи, порядок и удаление карт закрыты, пока она не
            завершится. Остальное менять можно.
          </NoticeBox>
        {/if}
        {#each maps as map, index (map.id)}
          {@const blockedReason = deleteBlockedReason(map)}
          <div
            class="materials-form-map"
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
              value={map.label}
              disabled={!!activeScene}
              onkeydown={(event) => {
                // Enter saves this label, not the whole form
                if (event.key !== 'Enter') return
                event.preventDefault()
                event.currentTarget.blur()
              }}
              onblur={(event) => void saveMapLabel(map, event.currentTarget)}
            />
            <div class="materials-form-map-actions">
              <IconButton
                icon="up"
                label="Выше: {map.label}"
                data-testid="materials-map-up"
                disabled={!!activeScene || imageBusy || index === 0}
                onclick={() => moveMap(map, -1)}
              />
              <IconButton
                icon="down"
                label="Ниже: {map.label}"
                data-testid="materials-map-down"
                disabled={!!activeScene || imageBusy || index === maps.length - 1}
                onclick={() => moveMap(map, 1)}
              />
              <IconButton
                icon={map.is_open_to_players ? 'eye' : 'eye-off'}
                label="{map.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {map.label}"
                data-testid="materials-map-access"
                disabled={imageBusy}
                onclick={() => void changeMaps(() => setLocationMapOpen(supabase, map.id, !map.is_open_to_players))}
              />
              <IconButton
                icon="trash"
                tone="danger"
                label="Удалить карту: {map.label}"
                title={blockedReason || 'Удалить карту'}
                data-testid="materials-map-delete"
                aria-disabled={!!blockedReason}
                disabled={imageBusy}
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
        <ImageDropTile
          shape="row"
          multiple
          label="Загрузить карту"
          hint="новая карта скрыта от игроков"
          testId="materials-map-upload"
          busy={imageBusy}
          onFiles={uploadMaps}
          onRejected={(message) => (mapError = message)}
        />
        {#if mapError}
          <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-map-error">
            {mapError}
          </StatusMessage>
        {/if}
      </div>
    {/if}
    <label class="materials-field">
      <FieldLabel>
        <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
      </FieldLabel>
      <TextArea
        placeholder="Что здесь на самом деле происходит"
        data-testid="materials-notes-input"
        bind:value={draft.notes}
      />
    </label>
  </form>
  <footer class="materials-foot">
    {#if error}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-form-error">{error}</StatusMessage>
    {:else if justSaved && !isDirty}
      <StatusMessage tone="info" icon="check" role="status" data-testid="materials-form-saved">
        Сохранено. Теперь можно добавить фон и карты.
      </StatusMessage>
    {/if}
    <div class="materials-foot-actions">
      <SecondaryButton
        data-testid="materials-cancel"
        disabled={saving}
        onclick={() => {
          draft = { ...saved }
          onclose()
        }}
      >
        Отмена
      </SecondaryButton>
      <PrimaryButton
        type="submit"
        form="materials-location-form"
        size="small"
        data-testid="materials-save"
        disabled={saving}
      >
        <span>{saving ? 'Сохраняем…' : 'Сохранить'}</span>
      </PrimaryButton>
    </div>
  </footer>
</aside>

<style>
  .materials-form-map {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;

    > :global(.status-message) {
      grid-column: 2 / -1;
    }
  }

  .materials-form-map-actions {
    display: flex;
    gap: 4px;
  }
</style>

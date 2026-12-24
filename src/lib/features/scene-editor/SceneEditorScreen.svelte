<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { onMount, untrack } from 'svelte'
  import './scene-editor.css'
  import SceneEditorNavigator from './SceneEditorNavigator.svelte'
  import SceneEditorSceneForm from './SceneEditorSceneForm.svelte'
  import SceneEditorLocationForm from './SceneEditorLocationForm.svelte'
  import SceneEditorNpcForm from './SceneEditorNpcForm.svelte'
  import SceneEditorHistoryView from './SceneEditorHistoryView.svelte'
  import SceneEditorSummary from './SceneEditorSummary.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { characterDisplayName as npcDisplayName } from '../characters/display-name.ts'
  import { readHistorySnapshot } from './history-snapshot.ts'
  import { ScenePhotoCopy } from './scene-photo-copy.svelte.ts'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { SavedNotice } from '../../ui/saved-notice.svelte.ts'
  import { router } from '../../router/router.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import {
    addSceneEditorSceneNpc,
    copySceneEditorScene,
    createSceneEditorPhoto,
    createSceneEditorScene,
    deleteSceneEditorNpc,
    deleteSceneEditorPhoto,
    deleteSceneEditorScene,
    downloadSceneEditorAsset,
    loadSceneEditorData,
    removeDeletedSceneFiles,
    removeSceneEditorAsset,
    removeSceneEditorSceneNpc,
    restoreSceneEditorScene,
    saveSceneEditorNpcNotes,
    saveSceneEditorSceneNotes,
    startSceneEditorScene,
    updateSceneEditorNpc,
    saveSceneEditorNpc,
    setNpcAmbush,
    updateSceneEditorPhoto,
    updateSceneEditorScene,
    uploadSceneEditorAsset,
    type SceneEditorData,
    type SceneEditorAssetBucket,
    type SceneEditorNpc,
    type SceneEditorPhoto,
    type SceneEditorScene,
  } from '../../repositories/scene-editor.ts'
  import { moveScenePhotoToLocation } from '../../repositories/location-photos.ts'
  import {
    createLocation,
    createLocationMap,
    deleteLocation,
    deleteLocationMap,
    nextMapLabel,
    nextOrder,
    reorderItems,
    setLocationInMaterials,
    updateLocation,
    updateLocationMap,
    type LocationMap,
    type LocationRow,
  } from '../../repositories/locations.ts'
  import { AppError, isWriteRefused } from '../../supabase/errors.ts'
  import { areNpcStatsValid, type NpcStats } from './validation.ts'
  import { ImageProcessingError, MAP_IMAGE_LIMITS, prepareImage } from './image-processing.ts'
  import MapEditor from '../map-editor/MapEditor.svelte'
  import { resetSceneEditorTableStatus, sceneEditorTableStatus } from './table-status.svelte.ts'
  import { initTableState, tableState } from '../../stores/table-state.svelte.ts'
  import { countLabel, formatClock, formatLongDate, formatRelativeTime, formatShortDate } from './format.ts'
  import type {
    EditorTab,
    EditorTabItem,
    MapItem,
    NavigatorEntry,
    NpcOption,
    PhotoItem,
    SaveIndicator,
    SceneStatus,
    SummaryAction,
    SummaryCopy,
    SummaryPreview,
    SummaryStatus,
    SummaryUsage,
    UsageItem,
  } from './types.ts'

  interface FormSnapshot {
    title: string
    alias: string
    occupation: string
    sceneLineText: string
    masterNotes: string
    locationId: string
    selectedMapId: string
    mapHidden: boolean
    stats: NpcStats
  }
  type PendingAction =
    | { type: 'tab'; tab: EditorTab }
    | { type: 'entry'; id: string }
    | { type: 'open-location'; id: string }
    | { type: 'create-draft' }
    | { type: 'discard-draft' }
    | { type: 'leave'; proceed: () => void }

  const AUTOSAVE_DELAY_MS = 500
  const DELETE_CONFIRM_MS = 4000
  const DEFAULT_STATS: NpcStats = { sleep: 10, hunger: 10, physical: 10, mental: 10 }
  const PHOTO_IMAGE_LIMIT = { maxBytes: 51_200, maxDimension: 1920 }
  const MAP_FORMS: [string, string, string] = ['карта', 'карты', 'карт']
  const SCENE_FORMS: [string, string, string] = ['сцена', 'сцены', 'сцен']
  const CREATE_LABELS: Partial<Record<EditorTab, string>> = {
    scenes: 'Новая сцена',
    locations: 'Новая локация',
    npcs: 'Новый NPC',
  }
  const FIELD_NAMES: Record<keyof FormSnapshot, string> = {
    title: 'название',
    alias: 'кличка',
    occupation: 'род занятий',
    sceneLineText: 'строка сцены',
    masterNotes: 'заметки мастера',
    locationId: 'локация',
    selectedMapId: 'стартовая карта',
    mapHidden: 'видимость карты',
    stats: 'показатели',
  }

  let data = $state<SceneEditorData | null>(null)
  let selectedTab = $state<EditorTab>('scenes')
  let selectedId = $state<string | null>(null)
  let draftOpen = $state(false)
  let searchQuery = $state('')
  let locationFilter = $state('')
  let title = $state('')
  let alias = $state('')
  let occupation = $state('')
  let sceneLineText = $state('')
  let masterNotes = $state('')
  const notesSaved = new SavedNotice()
  let locationId = $state('')
  let selectedMapId = $state('')
  let mapHidden = $state(false)
  let stats = $state<NpcStats>({ ...DEFAULT_STATS })
  let savedSnapshot = $state<FormSnapshot | null>(null)
  let loading = $state(true)
  let saving = $state(false)
  let saveError = $state(false)
  let saveStatus = $state('Загрузка данных…')
  let lastSavedAt = $state<Date | null>(null)
  let titleError = $state(false)
  let errorMessage = $state('')
  let pendingAction = $state<PendingAction | null>(null)
  let confirmSaving = $state(false)
  let deleteArmed = $state(false)
  let deleteArmTimer: ReturnType<typeof setTimeout> | undefined
  let selectedImageFile = $state<File | null>(null)
  let imageUploadBusy = $state(false)
  let imageUploadError = $state('')
  let npcBusy = $state(false)
  const photoCopy = new ScenePhotoCopy()
  // What did not get into the copy that is open now
  let copyNotice = $state<{ sceneId: string; text: string } | null>(null)
  let copyError = $state('')
  let copyLocationId = $state('')
  // The request that creates a copy: leaving waits for it, or its photos would never be copied
  let copyRequest: Promise<void> | null = null
  // Leaving a copy whose photos are not all there waits for an answer
  let copyLeave = $state.raw<(() => void) | null>(null)
  // Caption, visibility, map label and order saves run one after another without locking the editor
  let metadataQueue: Promise<void> = Promise.resolve()
  let metadataSavesPending = $state(0)
  let assetPreviewUrls = $state<Record<string, string>>({})
  const assetPreviewRequests = new Map<string, Promise<void>>()
  let isDestroyed = false

  let autosaveTimer: ReturnType<typeof setTimeout> | undefined
  let activeSavePromise: Promise<boolean> | null = null
  let saveQueued = false
  let loadVersion = 0

  // ---------- derived data ----------
  // No counts until the data is read: a zero would look like lost scenes
  const tabs = $derived<EditorTabItem[]>([
    {
      id: 'scenes',
      label: 'Сцены',
      count: data?.scenes.filter((scene) => scene.status !== 'completed').length,
      createLabel: CREATE_LABELS.scenes,
    },
    { id: 'locations', label: 'Локации', count: data?.locations.length, createLabel: CREATE_LABELS.locations },
    { id: 'npcs', label: 'NPC', count: data?.npcs.length, createLabel: CREATE_LABELS.npcs },
    {
      id: 'history',
      label: 'История',
      count: data?.scenes.filter((scene) => scene.status === 'completed').length,
    },
  ])
  const activeTab = $derived(tabs.find((tab) => tab.id === selectedTab) ?? tabs[0])
  const formOpen = $derived(draftOpen || selectedId !== null)
  const isNewDraft = $derived(draftOpen && selectedId === null)
  const selectedScene = $derived<SceneEditorScene | null>(data?.scenes.find((scene) => scene.id === selectedId) ?? null)
  const activeScene = $derived(data?.scenes.find((scene) => scene.status === 'active') ?? null)
  const readOnly = $derived(selectedTab === 'history' || selectedScene?.status === 'completed')
  const npcStatsValid = $derived(selectedTab !== 'npcs' || areNpcStatsValid(stats))
  const isDirty = $derived.by(() => {
    if (!formOpen || readOnly || !savedSnapshot) return false
    return !areSnapshotsEqual(captureSnapshot(), savedSnapshot)
  })
  const hasUnsavedWork = $derived(isDirty || saving || saveError || imageUploadBusy)
  // An NPC needs a full name or an alias, everything else needs a title
  const hasTitle = $derived(!!title.trim() || (selectedTab === 'npcs' && !!alias.trim()))
  const canSave = $derived(
    formOpen && !readOnly && hasTitle && (selectedTab !== 'scenes' || !!locationId) && npcStatsValid,
  )
  const locationOptions = $derived(
    (data?.locations ?? []).map((location) => ({ id: location.id, title: location.title })),
  )
  const locationTitles = $derived(new Map((data?.locations ?? []).map((location) => [location.id, location.title])))

  // History shows the copy each scene saved, so later edits and deletions do not leak into it
  const historyViews = $derived(
    new Map((data?.snapshots ?? []).map((row) => [row.scene_id, readHistorySnapshot(row.snapshot)])),
  )
  function historyLocationTitle(scene: SceneEditorScene) {
    return historyViews.get(scene.id)?.locationTitle || (locationTitles.get(scene.location_id ?? '') ?? 'без локации')
  }
  const filterLocations = $derived.by(() => {
    if (selectedTab !== 'history') return locationOptions
    const deleted = new Set((data?.scenes ?? []).filter((scene) => !scene.location_id).map(historyLocationTitle))
    return [...locationOptions, ...[...deleted].map((name) => ({ id: `deleted:${name}`, title: `${name} · удалена` }))]
  })

  const allEntries = $derived.by<NavigatorEntry[]>(() => {
    if (!data) return []
    const source = data
    if (selectedTab === 'locations') {
      return source.locations.map((location) => {
        const mapCount = source.maps.filter((map) => map.location_id === location.id).length
        const sceneCount = source.scenes.filter((scene) => scene.location_id === location.id).length
        return {
          id: location.id,
          title: location.title,
          meta: `${countLabel(mapCount, MAP_FORMS)} · ${countLabel(sceneCount, SCENE_FORMS)}`,
          when: '',
          live: activeScene?.location_id === location.id,
          showImage: false,
        }
      })
    }
    if (selectedTab === 'npcs') {
      return source.npcs.map((npc) => ({
        id: npc.id,
        title: npcDisplayName(npc),
        meta: npc.occupation,
        when: '',
        live: !!activeScene && source.sceneNpcs.some((row) => row.npc_id === npc.id && row.scene_id === activeScene.id),
        showImage: true,
        imageUrl: npc.portrait_path ? (assetPreviewUrls[`portraits:${npc.portrait_path}`] ?? null) : null,
      }))
    }
    const isHistory = selectedTab === 'history'
    const scenes = source.scenes.filter((scene) =>
      isHistory ? scene.status === 'completed' : scene.status !== 'completed',
    )
    if (isHistory) scenes.sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
    return scenes.map((scene) => {
      const photoCount =
        source.photos.filter((photo) => photo.scene_id === scene.id).length +
        source.locationPhotos.filter((photo) => photo.location_id === scene.location_id).length
      const npcCount = source.sceneNpcs.filter((row) => row.scene_id === scene.id).length
      const location = isHistory
        ? historyLocationTitle(scene)
        : (locationTitles.get(scene.location_id ?? '') ?? 'без локации')
      return {
        id: scene.id,
        title: scene.title,
        meta: isHistory ? location : `${location} · ${photoCount} фото · ${npcCount} NPC`,
        when: isHistory ? formatShortDate(scene.completed_at) : formatRelativeTime(scene.updated_at),
        live: scene.status === 'active',
        status: scene.status,
        showImage: false,
        locationKey: scene.location_id ?? `deleted:${location}`,
      }
    })
  })
  const entries = $derived.by(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    const filterByLocation = (selectedTab === 'scenes' || selectedTab === 'history') && !!locationFilter
    return allEntries.filter((entry) => {
      if (!entry.title.toLocaleLowerCase().includes(query)) return false
      if (!filterByLocation) return true
      return entry.locationKey === locationFilter
    })
  })

  const currentLocationId = $derived(selectedTab === 'locations' ? selectedId : locationId)
  const currentLocationMaps = $derived(
    [...(data?.maps ?? [])]
      .filter((map) => map.location_id === currentLocationId)
      .sort((a, b) => a.sort_order - b.sort_order),
  )
  const currentScenePhotos = $derived((data?.photos ?? []).filter((photo) => photo.scene_id === selectedId))
  const currentLocationPhotos = $derived(
    (data?.locationPhotos ?? []).filter((photo) => photo.location_id === currentLocationId),
  )
  const currentNpc = $derived(selectedTab === 'npcs' ? (data?.npcs.find((npc) => npc.id === selectedId) ?? null) : null)
  const sceneNpcIds = $derived(
    new Set((data?.sceneNpcs ?? []).filter((row) => row.scene_id === selectedId).map((row) => row.npc_id)),
  )

  const ambushNpcIds = $derived(
    new Set((data?.ambushes ?? []).filter((row) => row.scene_id === selectedId).map((row) => row.npc_id)),
  )

  // A completed scene keeps its own copy and holds neither its location nor its map
  const blockingScenes = $derived((data?.scenes ?? []).filter((scene) => scene.status !== 'completed'))
  const mapItems = $derived<MapItem[]>(
    currentLocationMaps.map((map, index) => {
      const locationIsActive = activeScene?.location_id === map.location_id
      const referencingScenes = blockingScenes.filter((scene) => scene.selected_map_id === map.id)
      let deleteReason = ''
      if (locationIsActive) deleteReason = 'Используется в активной сцене. Сначала заверши её на игровом столе.'
      else if (referencingScenes.length)
        deleteReason = `Карту выбрала сцена «${referencingScenes[0].title}». Сначала выбери в ней другую карту.`
      let editReason = ''
      if (locationIsActive) editReason = 'Локация в активной сцене: карты не правятся, пока сцена не завершится.'
      return {
        id: map.id,
        number: index + 1,
        label: map.label,
        previewUrl: assetPreviewUrls[`location-maps:${map.storage_path}`] ?? null,
        canEdit: !editReason,
        isDrawn: map.is_drawn,
        canDelete: !deleteReason,
        deleteReason,
        editReason,
        meta: referencingScenes.length ? `стартовая в «${referencingScenes[0].title}»` : '',
      }
    }),
  )
  const photoItems = $derived<PhotoItem[]>(
    currentScenePhotos.map((photo) => ({
      id: photo.id,
      caption: photo.caption,
      previewUrl: assetPreviewUrls[`scene-photos:${photo.storage_path}`] ?? null,
      hidden: photo.hidden,
      canDelete: selectedScene?.status === 'ready',
      deleteReason:
        selectedScene?.status === 'active'
          ? 'Фото активной сцены удалить нельзя. Сначала заверши сцену на игровом столе.'
          : 'Фото завершённой сцены защищены.',
    })),
  )
  const npcOptions = $derived<NpcOption[]>(
    (data?.npcs ?? []).map((npc) => ({
      id: npc.id,
      name: npcDisplayName(npc),
      occupation: npc.occupation,
      portraitUrl: npc.portrait_path ? (assetPreviewUrls[`portraits:${npc.portrait_path}`] ?? null) : null,
      selected: sceneNpcIds.has(npc.id),
      ambush: ambushNpcIds.has(npc.id),
    })),
  )
  const portraitPreviewUrl = $derived(
    currentNpc?.portrait_path ? (assetPreviewUrls[`portraits:${currentNpc.portrait_path}`] ?? null) : null,
  )
  const historySnapshot = $derived.by(() => {
    if (selectedTab !== 'history' || !selectedId) return null
    const snapshot = data?.snapshots.find((row) => row.scene_id === selectedId)?.snapshot
    return snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot) ? snapshot : null
  })
  const historyView = $derived(selectedTab === 'history' ? (historyViews.get(selectedId ?? '') ?? null) : null)
  const historyNpcs = $derived<NpcOption[]>(
    (historyView?.npcs ?? []).map((npc) => ({
      id: npc.id,
      name: npcDisplayName(npc),
      occupation: npc.occupation,
      portraitUrl: npc.portraitPath ? (assetPreviewUrls[`portraits:${npc.portraitPath}`] ?? null) : null,
      selected: true,
    })),
  )
  // Photos of the scene, then those the location had and still has
  const historyPhotos = $derived<PhotoItem[]>([
    ...photoItems,
    ...(historyView?.locationPhotos ?? []).flatMap(({ id, caption, hidden }) => {
      const photo = data?.locationPhotos.find((item) => item.id === id)
      if (!photo) return []
      const previewUrl = assetPreviewUrls[`location-photos:${photo.storage_path}`] ?? null
      return [{ id, caption, hidden, previewUrl, canDelete: false, deleteReason: '', ofLocation: true }]
    }),
  ])
  const historyMap = $derived(
    historyView?.map
      ? {
          label: historyView.map.label,
          previewUrl: assetPreviewUrls[`location-maps:${historyView.map.storagePath}`] ?? null,
        }
      : null,
  )
  const historyLineText = $derived(
    typeof historySnapshot?.scene_line_text === 'string' ? historySnapshot.scene_line_text : sceneLineText,
  )
  const historyNotes = $derived(
    typeof historySnapshot?.master_notes === 'string' ? historySnapshot.master_notes : masterNotes,
  )

  // ---------- summary ----------
  const usageItems = $derived.by<UsageItem[]>(() => {
    if (!data || !selectedId) return []
    if (selectedTab === 'locations') {
      return data.scenes
        .filter((scene) => scene.location_id === selectedId)
        .map((scene) => ({ id: scene.id, title: scene.title, status: scene.status as SceneStatus }))
    }
    if (selectedTab === 'npcs') {
      const sceneIds = new Set(data.sceneNpcs.filter((row) => row.npc_id === selectedId).map((row) => row.scene_id))
      return data.scenes
        .filter((scene) => sceneIds.has(scene.id))
        .map((scene) => ({ id: scene.id, title: scene.title, status: scene.status as SceneStatus }))
    }
    return []
  })
  // «Задействован в 1 сцене», «… в 3 сценах»; a location is feminine
  const SCENE_IN_FORMS: [string, string, string] = ['сцене', 'сценах', 'сценах']
  const usageLine = $derived.by(() => {
    if (!selectedId) return 'новая'
    const used = selectedTab === 'locations' ? 'Задействована' : 'Задействован'
    return usageItems.length
      ? `${used} в ${countLabel(usageItems.length, SCENE_IN_FORMS)}`
      : `Не ${used.toLowerCase()} в сценах`
  })
  const summaryStatus = $derived<SummaryStatus>(
    selectedTab === 'scenes' || selectedTab === 'history'
      ? isNewDraft
        ? 'draft'
        : ((selectedScene?.status as SummaryStatus | undefined) ?? 'none')
      : isNewDraft
        ? 'draft'
        : 'none',
  )
  const summaryComposition = $derived.by(() => {
    if (!formOpen || !data) return ''
    if (selectedTab === 'locations') {
      const sceneCount = usageItems.length
      return `${countLabel(currentLocationMaps.length, MAP_FORMS)} · ${countLabel(sceneCount, SCENE_FORMS)}`
    }
    if (selectedTab === 'npcs') {
      return `${occupation.trim() || 'род занятий не указан'} · ${countLabel(usageItems.length, SCENE_FORMS)}`
    }
    const location =
      selectedTab === 'history' && selectedScene
        ? historyLocationTitle(selectedScene)
        : (locationTitles.get(locationId) ?? 'без локации')
    const photoCount =
      selectedTab === 'history' ? historyPhotos.length : currentScenePhotos.length + currentLocationPhotos.length
    return `${location} · ${countLabel(currentLocationMaps.length, MAP_FORMS)} · ${photoCount} фото · ${sceneNpcIds.size} NPC`
  })
  const summaryPreview = $derived.by<SummaryPreview | null>(() => {
    if (!formOpen || (selectedTab !== 'scenes' && selectedTab !== 'history')) return null
    if (selectedTab === 'history') {
      return {
        mapUrl: historyMap?.previewUrl ?? null,
        mapLabel: historyMap?.label ?? '',
        sceneLineText: historyLineText,
      }
    }
    const map = currentLocationMaps.find((item) => item.id === selectedMapId)
    return {
      mapUrl: map ? (assetPreviewUrls[`location-maps:${map.storage_path}`] ?? null) : null,
      mapLabel: map?.label ?? '',
      sceneLineText,
    }
  })
  const summaryUsage = $derived<SummaryUsage | null>(
    formOpen && (selectedTab === 'locations' || selectedTab === 'npcs')
      ? { label: 'Используется', items: usageItems }
      : null,
  )
  const saveIndicator = $derived.by<SaveIndicator | null>(() => {
    if (!formOpen || readOnly) return null
    if (saving) return { tone: 'saving', text: 'Сохранение…', at: '' }
    if (saveError) return { tone: 'error', text: 'Ошибка сохранения', at: '' }
    if (isNewDraft) return { tone: 'draft', text: 'Черновик не сохранён', at: '' }
    if (isDirty) return { tone: 'dirty', text: saveStatus, at: '' }
    return { tone: 'saved', text: saveStatus, at: lastSavedAt ? formatClock(lastSavedAt) : '' }
  })
  const deleteBlockedReason = $derived.by(() => {
    if (!data || !selectedId) return ''
    if (photoCopy.running && photoCopy.sceneId === selectedId) return 'Дождись, пока скопируются фото.'
    if (selectedTab === 'scenes' || selectedTab === 'history') {
      return selectedScene?.status === 'active' ? 'Сцена идёт на столе. Сначала заверши её на игровом столе.' : ''
    }
    if (selectedTab === 'locations' && usageItems.some((item) => item.status !== 'completed')) {
      return 'Локацию используют готовые или активная сцены. Сначала выбери в них другую локацию или удали их.'
    }
    if (selectedTab === 'npcs' && usageItems.length) {
      return usageItems.some((item) => item.status === 'completed')
        ? 'NPC есть в завершённой сцене, поэтому удалить его нельзя.'
        : 'NPC стоит в сценах. Сначала убери его из них.'
    }
    return ''
  })
  const summaryAction = $derived.by<SummaryAction | null>(() => {
    if (selectedTab === 'scenes' && isNewDraft) {
      return { kind: 'start', disabled: true, note: 'Запустить можно после сохранения сцены.' }
    }
    if (!selectedScene) return null
    const otherActive = activeScene && activeScene.id !== selectedScene.id ? activeScene : null
    const blockedNote = otherActive
      ? `На столе уже идёт «${otherActive.title}». Сначала заверши её на игровом столе.`
      : ''
    if (selectedTab === 'scenes' && selectedScene.status === 'ready') {
      if (photoCopy.running && photoCopy.sceneId === selectedScene.id) {
        return { kind: 'start', disabled: true, note: 'Дождись, пока скопируются фото.' }
      }
      return { kind: 'start', disabled: !!otherActive, note: blockedNote }
    }
    if (selectedTab === 'history' && selectedScene.status === 'completed' && selectedScene.location_id) {
      return { kind: 'restore', disabled: !!otherActive, note: blockedNote }
    }
    return null
  })
  const summaryCopy = $derived.by<SummaryCopy | null>(() => {
    if (!selectedScene || selectedScene.status === 'active') return null
    return { disabled: photoCopy.running, error: copyError, needsLocation: !selectedScene.location_id }
  })
  const pendingChanges = $derived.by(() => {
    if (!savedSnapshot || readOnly) return []
    const current = captureSnapshot()
    const changes = (Object.keys(FIELD_NAMES) as (keyof FormSnapshot)[]).filter((key) => {
      if (key === 'stats') return JSON.stringify(current.stats) !== JSON.stringify(savedSnapshot?.stats)
      const before = savedSnapshot?.[key] as string
      const after = current[key] as string
      return key === 'title' || key === 'alias' || key === 'occupation'
        ? before.trim() !== after.trim()
        : before !== after
    })
    return changes.map((key) => FIELD_NAMES[key])
  })

  // ---------- effects ----------
  $effect(() => {
    if (!data) return

    const assets: { bucket: SceneEditorAssetBucket; path: string }[] = []
    currentLocationMaps.forEach((map) => assets.push({ bucket: 'location-maps', path: map.storage_path }))
    if (selectedTab === 'scenes' || selectedTab === 'history') {
      currentScenePhotos.forEach((photo) => assets.push({ bucket: 'scene-photos', path: photo.storage_path }))
    }
    if (selectedTab !== 'locations') {
      data.npcs.forEach((npc) => {
        if (npc.portrait_path) assets.push({ bucket: 'portraits', path: npc.portrait_path })
      })
    }
    historyView?.locationPhotos.forEach(({ id }) => {
      const photo = data?.locationPhotos.find((item) => item.id === id)
      if (photo) assets.push({ bucket: 'location-photos', path: photo.storage_path })
    })
    if (historyView?.map?.storagePath) assets.push({ bucket: 'location-maps', path: historyView.map.storagePath })
    historyView?.npcs.forEach((npc) => {
      if (npc.portraitPath) assets.push({ bucket: 'portraits', path: npc.portraitPath })
    })
    assets.forEach(({ bucket, path }) => void ensureAssetPreview(bucket, path))
  })

  // What is on the table now, for the header link and the bottom bar
  $effect(() => {
    if (!data) return
    const scene = activeScene
    const photos = scene ? data.photos.filter((photo) => photo.scene_id === scene.id) : []
    const locationPhotos = scene ? data.locationPhotos.filter((photo) => photo.location_id === scene.location_id) : []
    const npcIds = new Set(
      scene ? data.sceneNpcs.filter((row) => row.scene_id === scene.id).map((row) => row.npc_id) : [],
    )
    Object.assign(sceneEditorTableStatus, {
      loaded: true,
      activeTitle: scene?.title ?? '',
      mapLabel: scene ? (data.maps.find((map) => map.id === scene.selected_map_id)?.label ?? '') : '',
      visiblePhotos:
        photos.filter((photo) => !photo.hidden).length +
        locationPhotos.filter((photo) => photo.is_open_to_players).length,
      totalPhotos: photos.length + locationPhotos.length,
      npcNames: data.npcs.filter((npc) => npcIds.has(npc.id)).map(npcDisplayName),
      editingActive: !!scene && selectedTab === 'scenes' && selectedId === scene.id,
    })
  })

  // A scene started or finished in another tab or device changes table_state: reread so the bar,
  // the header dot and the start button do not show the table as it was at load
  let lastTableSceneId: string | null | undefined
  $effect(() => {
    const tableSceneId = tableState.activeSceneId
    untrack(() => {
      if (lastTableSceneId !== undefined && tableSceneId !== lastTableSceneId) void reloadData({ preserveForm: true })
      lastTableSceneId = tableSceneId
    })
  })

  onMount(() => {
    const stopTableState = initTableState()
    void reloadData()
    const guardLeave = (proceed: () => void): boolean => {
      if (copyRequest) {
        void copyRequest.then(() => {
          if (!isDestroyed && guardLeave(proceed)) proceed()
        })
        return false
      }
      if (photoCopy.isUnfinished) {
        copyLeave = () => {
          if (hasUnsavedWork) pendingAction = { type: 'leave', proceed }
          else proceed()
        }
        return false
      }
      if (!hasUnsavedWork) {
        if (!metadataSavesPending) return true
        void metadataQueue.then(proceed)
        return false
      }
      clearAutosaveTimer()
      pendingAction = { type: 'leave', proceed }
      return false
    }
    router.setBeforeLeaveGuard(guardLeave)
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedWork && !metadataSavesPending && !photoCopy.isUnfinished) return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      isDestroyed = true
      photoCopy.abandon()
      clearAutosaveTimer()
      clearTimeout(deleteArmTimer)
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      stopTableState()
      Object.values(assetPreviewUrls).forEach((previewUrl) => URL.revokeObjectURL(previewUrl))
      resetSceneEditorTableStatus()
    }
  })

  // ---------- asset previews ----------
  function getAssetPreviewKey(bucket: SceneEditorAssetBucket, path: string) {
    return `${bucket}:${path}`
  }

  function setAssetPreview(bucket: SceneEditorAssetBucket, path: string, file: Blob) {
    const key = getAssetPreviewKey(bucket, path)
    const previousUrl = assetPreviewUrls[key]
    if (previousUrl) URL.revokeObjectURL(previousUrl)
    assetPreviewUrls = { ...assetPreviewUrls, [key]: URL.createObjectURL(file) }
  }

  function revokeAssetPreview(bucket: SceneEditorAssetBucket, path: string) {
    const key = getAssetPreviewKey(bucket, path)
    const previewUrl = assetPreviewUrls[key]
    if (!previewUrl) return
    URL.revokeObjectURL(previewUrl)
    const nextUrls = { ...assetPreviewUrls }
    delete nextUrls[key]
    assetPreviewUrls = nextUrls
  }

  function isAssetInData(bucket: SceneEditorAssetBucket, path: string) {
    if (!data) return false
    // History shows files of maps and NPCs that may be deleted by now
    for (const view of historyViews.values()) {
      if (view?.map?.storagePath === path || view?.npcs.some((npc) => npc.portraitPath === path)) return true
    }
    if (bucket === 'location-maps') return data.maps.some((map) => map.storage_path === path)
    if (bucket === 'location-photos') return data.locationPhotos.some((photo) => photo.storage_path === path)
    if (bucket === 'scene-photos') return data.photos.some((photo) => photo.storage_path === path)
    return data.npcs.some((npc) => npc.portrait_path === path)
  }

  function ensureAssetPreview(bucket: SceneEditorAssetBucket, path: string): Promise<void> {
    const key = getAssetPreviewKey(bucket, path)
    if (assetPreviewUrls[key]) return Promise.resolve()
    const existingRequest = assetPreviewRequests.get(key)
    if (existingRequest) return existingRequest

    const request = downloadSceneEditorAsset(supabase, bucket, path)
      .then((file) => {
        // The asset may have been removed or replaced while it was downloading
        if (!isDestroyed && isAssetInData(bucket, path)) setAssetPreview(bucket, path, file)
      })
      .catch((error) => {
        console.error(error)
      })
      .finally(() => assetPreviewRequests.delete(key))
    assetPreviewRequests.set(key, request)
    return request
  }

  // ---------- form state ----------
  function clearAutosaveTimer() {
    clearTimeout(autosaveTimer)
    autosaveTimer = undefined
  }

  function disarmDelete() {
    clearTimeout(deleteArmTimer)
    deleteArmTimer = undefined
    deleteArmed = false
  }

  function captureSnapshot(): FormSnapshot {
    return {
      title,
      alias,
      occupation,
      sceneLineText,
      masterNotes,
      locationId,
      selectedMapId,
      mapHidden,
      stats: { ...stats },
    }
  }

  function areSnapshotsEqual(a: FormSnapshot, b: FormSnapshot): boolean {
    return (
      a.title.trim() === b.title.trim() &&
      a.alias.trim() === b.alias.trim() &&
      a.occupation.trim() === b.occupation.trim() &&
      a.sceneLineText === b.sceneLineText &&
      a.masterNotes === b.masterNotes &&
      a.locationId === b.locationId &&
      a.selectedMapId === b.selectedMapId &&
      a.mapHidden === b.mapHidden &&
      a.stats.sleep === b.stats.sleep &&
      a.stats.hunger === b.stats.hunger &&
      a.stats.physical === b.stats.physical &&
      a.stats.mental === b.stats.mental
    )
  }

  function getErrorMessage(error: unknown) {
    if (error instanceof AppError) {
      if (error.kind === 'forbidden') return 'Нет прав для работы с редактором.'
      if (error.kind === 'network') return 'Не удалось связаться с базой данных. Проверь подключение и повтори попытку.'
      if (error.kind === 'rate-limit') return 'Слишком много запросов. Подожди немного и повтори попытку.'
      if (error.kind === 'not-found' || error.kind === 'server') return error.message
    }
    return 'Произошла непредвиденная ошибка. Проверь данные и повтори попытку.'
  }

  function upsertLocationInData(location: LocationRow) {
    if (!data) return
    const next = data.locations.some((item) => item.id === location.id)
      ? data.locations.map((item) => (item.id === location.id ? location : item))
      : [...data.locations, location]
    next.sort((a, b) => a.title.localeCompare(b.title))
    data = { ...data, locations: next }
  }

  function upsertMapInData(map: LocationMap) {
    if (!data) return
    const next = data.maps.some((item) => item.id === map.id)
      ? data.maps.map((item) => (item.id === map.id ? map : item))
      : [...data.maps, map]
    next.sort((a, b) => a.sort_order - b.sort_order)
    data = { ...data, maps: next }
  }

  function upsertPhotoInData(photo: SceneEditorPhoto) {
    if (!data) return
    const next = data.photos.some((item) => item.id === photo.id)
      ? data.photos.map((item) => (item.id === photo.id ? photo : item))
      : [...data.photos, photo]
    next.sort((a, b) => a.sort_order - b.sort_order)
    data = { ...data, photos: next }
  }

  function upsertNpcInData(npc: SceneEditorNpc) {
    if (!data) return
    const next = data.npcs.some((item) => item.id === npc.id)
      ? data.npcs.map((item) => (item.id === npc.id ? npc : item))
      : [...data.npcs, npc]
    next.sort((a, b) => npcDisplayName(a).localeCompare(npcDisplayName(b), 'ru'))
    data = { ...data, npcs: next }
  }

  function upsertSceneInData(scene: SceneEditorScene) {
    if (!data) return
    const rest = data.scenes.filter((item) => item.id !== scene.id)
    data = { ...data, scenes: [scene, ...rest] }
  }

  // ---------- images ----------
  const ORPHANED_UPLOAD_WARNING = 'Загруженный файл не удалось удалить из хранилища.'

  async function cleanupUploadedAsset(bucket: SceneEditorAssetBucket, path: string) {
    try {
      await removeSceneEditorAsset(supabase, bucket, path)
      return true
    } catch (error) {
      console.error(error)
      return false
    }
  }

  async function uploadImages(files: File[]) {
    for (const file of files) {
      if (!(await uploadSelectedImage(file))) break
    }
  }

  async function uploadSelectedImage(file: File): Promise<boolean> {
    if (imageUploadBusy || !selectedId) return false

    const bucket: SceneEditorAssetBucket =
      selectedTab === 'locations' ? 'location-maps' : selectedTab === 'npcs' ? 'portraits' : 'scene-photos'
    const limits = bucket === 'location-maps' ? MAP_IMAGE_LIMITS : PHOTO_IMAGE_LIMIT
    imageUploadBusy = true
    imageUploadError = ''
    let uploadWarning = ''

    try {
      const preparedFile = await prepareImage(file, limits)
      const extension = preparedFile.type === 'image/webp' ? 'webp' : 'jpg'

      if (bucket === 'location-maps') {
        const mapId = crypto.randomUUID()
        const path = `locations/${selectedId}/${mapId}.${extension}`
        await uploadSceneEditorAsset(supabase, bucket, path, preparedFile)
        try {
          const map = await createLocationMap(supabase, {
            id: mapId,
            location_id: selectedId,
            label: nextMapLabel(currentLocationMaps),
            storage_path: path,
            sort_order: nextOrder(currentLocationMaps),
          })
          upsertMapInData(map)
          setAssetPreview(bucket, path, preparedFile)
          markSaved('Карта загружена')
        } catch (error) {
          if (isWriteRefused(error) && !(await cleanupUploadedAsset(bucket, path)))
            uploadWarning = ORPHANED_UPLOAD_WARNING
          throw error
        }
      } else if (bucket === 'portraits') {
        const npc = data?.npcs.find((item) => item.id === selectedId)
        if (!npc) throw new AppError('not-found', 'NPC не найден. Обнови список и попробуй снова.')
        const previousPath = npc.portrait_path
        const path = `npcs/${npc.id}-${crypto.randomUUID()}.${extension}`
        await uploadSceneEditorAsset(supabase, bucket, path, preparedFile)
        try {
          const savedNpc = await updateSceneEditorNpc(supabase, npc.id, { portrait_path: path })
          upsertNpcInData(savedNpc)
          setAssetPreview(bucket, path, preparedFile)
          markSaved('Портрет обновлён')
        } catch (error) {
          if (isWriteRefused(error) && !(await cleanupUploadedAsset(bucket, path)))
            uploadWarning = ORPHANED_UPLOAD_WARNING
          throw error
        }
        if (previousPath) {
          revokeAssetPreview(bucket, previousPath)
          if (!(await cleanupUploadedAsset(bucket, previousPath))) {
            uploadWarning = 'Портрет обновлён, но предыдущий файл не удалось удалить из хранилища.'
          }
        }
      } else {
        const scene = data?.scenes.find((item) => item.id === selectedId)
        if (!scene || scene.status === 'completed') {
          throw new AppError('forbidden', 'В завершённую сцену нельзя добавлять фотографии.')
        }
        const photoId = crypto.randomUUID()
        const path = `scenes/${scene.id}/${photoId}.${extension}`
        await uploadSceneEditorAsset(supabase, bucket, path, preparedFile)
        try {
          const photo = await createSceneEditorPhoto(supabase, {
            id: photoId,
            scene_id: scene.id,
            storage_path: path,
            caption: '',
            hidden: false,
            sort_order: nextOrder(currentScenePhotos),
          })
          upsertPhotoInData(photo)
          setAssetPreview(bucket, path, preparedFile)
          markSaved('Фото загружено')
        } catch (error) {
          if (isWriteRefused(error) && !(await cleanupUploadedAsset(bucket, path)))
            uploadWarning = ORPHANED_UPLOAD_WARNING
          throw error
        }
      }

      selectedImageFile = null
      imageUploadError = uploadWarning
      return true
    } catch (error) {
      console.error(error)
      const message = error instanceof ImageProcessingError ? error.message : getErrorMessage(error)
      imageUploadError = uploadWarning ? `${message} ${uploadWarning}` : message
      return false
    } finally {
      imageUploadBusy = false
    }
  }

  async function removeSceneEditorMap(mapId: string) {
    const map = data?.maps.find((item) => item.id === mapId)
    if (!map || imageUploadBusy) return
    imageUploadBusy = true
    imageUploadError = ''
    let mapRowDeleted = false
    try {
      await metadataQueue
      await deleteLocationMap(supabase, map.id)
      mapRowDeleted = true
      if (data) data = { ...data, maps: data.maps.filter((item) => item.id !== map.id) }
      revokeAssetPreview('location-maps', map.storage_path)
      await removeSceneEditorAsset(supabase, 'location-maps', map.storage_path)
      markSaved('Карта удалена')
    } catch (error) {
      console.error(error)
      imageUploadError = mapRowDeleted
        ? 'Карта удалена, но её файл не удалось удалить из хранилища.'
        : getErrorMessage(error)
      await reloadData({ preserveForm: true })
    } finally {
      imageUploadBusy = false
    }
  }

  async function removeSceneEditorPhoto(photoId: string) {
    const photo = data?.photos.find((item) => item.id === photoId)
    if (!photo || imageUploadBusy) return
    imageUploadBusy = true
    imageUploadError = ''
    let photoRowDeleted = false
    try {
      await metadataQueue
      await deleteSceneEditorPhoto(supabase, photo.id)
      photoRowDeleted = true
      if (data) data = { ...data, photos: data.photos.filter((item) => item.id !== photo.id) }
      revokeAssetPreview('scene-photos', photo.storage_path)
      await removeSceneEditorAsset(supabase, 'scene-photos', photo.storage_path)
      markSaved('Фото удалено')
    } catch (error) {
      console.error(error)
      imageUploadError = photoRowDeleted
        ? 'Фото удалено, но его файл не удалось удалить из хранилища.'
        : getErrorMessage(error)
      await reloadData({ preserveForm: true })
    } finally {
      imageUploadBusy = false
    }
  }

  // The photo leaves the scene and is in every scene of the location from now on
  async function movePhotoToLocation(photoId: string) {
    if (imageUploadBusy) return
    imageUploadBusy = true
    imageUploadError = ''
    try {
      await metadataQueue
      // The location chosen in the form may not be saved yet
      if (isDirty && !(await saveChanges())) {
        imageUploadError = 'Фото не перенесено: сначала нужно сохранить правки.'
        return
      }
      const photo = data?.photos.find((item) => item.id === photoId)
      const targetId = data?.scenes.find((scene) => scene.id === photo?.scene_id)?.location_id
      if (!data || !photo || !targetId) return
      const { photo: moved, isClean } = await moveScenePhotoToLocation(supabase, photo, targetId)
      data = {
        ...data,
        photos: data.photos.filter((item) => item.id !== photoId),
        locationPhotos: [...data.locationPhotos.filter((item) => item.id !== photoId), moved],
      }
      revokeAssetPreview('scene-photos', photo.storage_path)
      if (!isClean) imageUploadError = 'Фото перенесено, но старый файл не удалось удалить из хранилища.'
      markSaved(
        moved.is_open_to_players ? 'Фото перенесено в локацию' : 'Фото перенесено в локацию и скрыто от игроков',
      )
    } catch (error) {
      console.error(error)
      imageUploadError = getErrorMessage(error)
      await reloadData({ preserveForm: true })
    } finally {
      imageUploadBusy = false
    }
  }

  async function removeNpcPortrait() {
    const npc = currentNpc
    if (!npc?.portrait_path || imageUploadBusy) return
    imageUploadBusy = true
    imageUploadError = ''
    const previousPath = npc.portrait_path
    let portraitPathCleared = false
    try {
      const savedNpc = await updateSceneEditorNpc(supabase, npc.id, { portrait_path: null })
      portraitPathCleared = true
      upsertNpcInData(savedNpc)
      revokeAssetPreview('portraits', previousPath)
      await removeSceneEditorAsset(supabase, 'portraits', previousPath)
      markSaved('Портрет удалён')
    } catch (error) {
      console.error(error)
      imageUploadError = portraitPathCleared
        ? 'Портрет убран из карточки, но его файл не удалось удалить из хранилища.'
        : getErrorMessage(error)
      await reloadData({ preserveForm: true })
    } finally {
      imageUploadBusy = false
    }
  }

  // ---------- the map editor ----------
  // The map that is open in it, 'new' for one that is not there yet
  let drawnMap = $state.raw<LocationMap | 'new' | null>(null)

  // The label may still be on its way to the server: the editor starts from the saved one
  async function openMapEditor(mapId: string | null) {
    if (!mapId) {
      drawnMap = 'new'
      return
    }
    const locationId = selectedId
    imageUploadError = ''
    await metadataQueue
    if (!imageUploadError && selectedId === locationId) drawnMap = data?.maps.find((map) => map.id === mapId) ?? null
  }

  function takeDrawnMap(map: LocationMap) {
    const previousPath = data?.maps.find((item) => item.id === map.id)?.storage_path
    upsertMapInData(map)
    if (previousPath && previousPath !== map.storage_path) revokeAssetPreview('location-maps', previousPath)
    markSaved('Карта сохранена')
  }

  // ---------- immediate saves: captions, visibility, map labels and order, NPC on the scene ----------
  function markSaved(message = 'Все изменения сохранены') {
    lastSavedAt = new Date()
    if (!isDirty && !saving && !saveError) saveStatus = message
  }

  function queueMetadataSave(save: () => Promise<void>): Promise<void> {
    metadataSavesPending += 1
    metadataQueue = metadataQueue.then(async () => {
      try {
        await save()
        markSaved()
      } catch (error) {
        console.error(error)
        imageUploadError = getErrorMessage(error)
        await reloadData({ preserveForm: true })
      } finally {
        metadataSavesPending -= 1
      }
    })
    return metadataQueue
  }

  function saveMapLabel(mapId: string, label: string) {
    const nextLabel = label.trim()
    return queueMetadataSave(async () => {
      const map = data?.maps.find((item) => item.id === mapId)
      if (!map || nextLabel === map.label) return
      if (!nextLabel) {
        imageUploadError = 'Подпись карты не может быть пустой.'
        return
      }
      upsertMapInData(await updateLocationMap(supabase, map.id, { label: nextLabel }))
    })
  }

  function moveMap(mapId: string, direction: -1 | 1) {
    const changed = reorderItems(currentLocationMaps, mapId, direction)
    if (!changed.length) return
    changed.forEach(upsertMapInData)
    return queueMetadataSave(async () => {
      for (const map of changed) {
        upsertMapInData(await updateLocationMap(supabase, map.id, { sort_order: map.sort_order }))
      }
    })
  }

  function updateSceneEditorPhotoMetadata(photoId: string, changes: { caption?: string; hidden?: boolean }) {
    const nextChanges = changes.caption === undefined ? changes : { ...changes, caption: changes.caption.trim() }
    return queueMetadataSave(async () => {
      const photo = data?.photos.find((item) => item.id === photoId)
      if (!photo) return
      const unchanged =
        (nextChanges.caption ?? photo.caption) === photo.caption &&
        (nextChanges.hidden ?? photo.hidden) === photo.hidden
      if (unchanged) return
      upsertPhotoInData(await updateSceneEditorPhoto(supabase, photoId, nextChanges))
    })
  }

  // With ambush players do not see the NPC; for an NPC already in the scene only that changes
  async function toggleSceneNpc(npcId: string, selected: boolean, ambush: boolean) {
    const sceneId = selectedId
    if (!data || !sceneId || npcBusy || selectedTab !== 'scenes') return
    const wasSelected = sceneNpcIds.has(npcId)
    const wasAmbush = ambushNpcIds.has(npcId)
    if (wasSelected === selected && wasAmbush === ambush) return
    const before = { sceneNpcs: data.sceneNpcs, ambushes: data.ambushes }
    const pair = { scene_id: sceneId, npc_id: npcId }
    const without = (rows: typeof before.sceneNpcs) =>
      rows.filter((row) => !(row.scene_id === sceneId && row.npc_id === npcId))
    npcBusy = true
    errorMessage = ''
    data = {
      ...data,
      sceneNpcs: selected ? [...without(before.sceneNpcs), pair] : without(before.sceneNpcs),
      ambushes: selected && ambush ? [...without(before.ambushes), pair] : without(before.ambushes),
    }
    try {
      if (!selected) await removeSceneEditorSceneNpc(supabase, sceneId, npcId)
      // Hiding also puts the NPC into the scene
      else if (ambush || wasSelected) await setNpcAmbush(supabase, sceneId, npcId, ambush)
      else await addSceneEditorSceneNpc(supabase, sceneId, npcId)
      if (wasSelected && selected) markSaved(ambush ? 'NPC в засаде' : 'NPC выведен из засады')
      else markSaved(selected ? 'NPC добавлен на сцену' : 'NPC убран со сцены')
    } catch (error) {
      console.error(error)
      if (data) data = { ...data, ...before }
      errorMessage = getErrorMessage(error)
    } finally {
      npcBusy = false
    }
  }

  // ---------- loading and switching ----------
  async function reloadData({ preserveForm = false }: { preserveForm?: boolean } = {}): Promise<boolean> {
    const currentLoad = ++loadVersion
    // Refreshes after a save or an action keep the editor on screen without the loading banner
    if (!data) loading = true
    // A background refresh, such as a new scene on the table, must not hide why the last save failed
    if (!saveError) errorMessage = ''
    try {
      const loaded = await loadSceneEditorData(supabase)
      if (currentLoad !== loadVersion) return true
      data = loaded
      if (!preserveForm && !isDirty && !saving) {
        if (selectedId) loadEntryFields(loaded, selectedId)
        saveStatus = 'Все изменения сохранены'
      }
      return true
    } catch (error) {
      if (currentLoad !== loadVersion) return false
      console.error(error)
      errorMessage = getErrorMessage(error)
      saveStatus = preserveForm ? 'Не удалось обновить список' : 'Не удалось загрузить данные'
      return false
    } finally {
      if (currentLoad === loadVersion) loading = false
    }
  }

  function getFirstMapId(source: SceneEditorData | null, forLocationId: string) {
    const maps = (source?.maps ?? []).filter((map) => map.location_id === forLocationId)
    maps.sort((a, b) => a.sort_order - b.sort_order)
    return maps[0]?.id ?? ''
  }

  function clearFields() {
    title = ''
    alias = ''
    occupation = ''
    sceneLineText = ''
    masterNotes = ''
    locationId = selectedTab === 'scenes' ? (data?.locations[0]?.id ?? '') : ''
    selectedMapId = selectedTab === 'scenes' ? getFirstMapId(data, locationId) : ''
    mapHidden = false
    stats = { ...DEFAULT_STATS }
  }

  function clearImageUploadState() {
    selectedImageFile = null
    imageUploadError = ''
  }

  function loadEntryFields(source: SceneEditorData, id: string) {
    if (selectedTab === 'locations') {
      const location = source.locations.find((item) => item.id === id)
      if (!location) return
      title = location.title
      alias = ''
      occupation = ''
      sceneLineText = ''
      masterNotes = ''
      locationId = location.id
      selectedMapId = ''
      mapHidden = false
      stats = { ...DEFAULT_STATS }
    } else if (selectedTab === 'npcs') {
      const npc = source.npcs.find((item) => item.id === id)
      if (!npc) return
      title = npc.name
      alias = npc.alias
      occupation = npc.occupation
      sceneLineText = ''
      masterNotes = source.npcNotes.get(id) ?? ''
      locationId = ''
      selectedMapId = ''
      mapHidden = false
      stats = { sleep: npc.sleep, hunger: npc.hunger, physical: npc.physical, mental: npc.mental }
    } else {
      const scene = source.scenes.find((item) => item.id === id)
      if (!scene) return
      title = scene.title
      alias = ''
      occupation = ''
      locationId = scene.location_id ?? ''
      selectedMapId = scene.selected_map_id ?? ''
      mapHidden = scene.map_hidden
      sceneLineText = scene.scene_line_text
      masterNotes = source.sceneNotes.get(id) ?? ''
      stats = { ...DEFAULT_STATS }
    }
    savedSnapshot = captureSnapshot()
  }

  function resetEditingState() {
    notesSaved.hide()
    clearAutosaveTimer()
    clearImageUploadState()
    disarmDelete()
    saveError = false
    titleError = false
    errorMessage = ''
    copyError = ''
    copyLocationId = ''
    copyNotice = null
  }

  function applySelectTab(tab: EditorTab) {
    resetEditingState()
    selectedTab = tab
    selectedId = null
    draftOpen = false
    searchQuery = ''
    locationFilter = ''
    clearFields()
    savedSnapshot = null
  }

  function applyCreateDraft() {
    if (!CREATE_LABELS[selectedTab]) return
    resetEditingState()
    selectedId = null
    draftOpen = true
    clearFields()
    savedSnapshot = captureSnapshot()
  }

  function applySelectEntry(id: string) {
    if (!data) return
    resetEditingState()
    draftOpen = false
    selectedId = id
    loadEntryFields(data, id)
    lastSavedAt = null
    saveStatus = 'Все изменения сохранены'
  }

  function applyDiscardDraft() {
    clearAutosaveTimer()
    saveError = false
    titleError = false
    errorMessage = ''
    if (selectedId !== null && !draftOpen && data) {
      loadEntryFields(data, selectedId)
      saveStatus = 'Изменения отменены'
      return
    }
    draftOpen = false
    selectedId = null
    clearFields()
    savedSnapshot = null
  }

  async function requestSwitch(action: PendingAction) {
    // A caption saved on blur goes first, so the switch does not ask about it
    await metadataQueue
    await copyRequest
    if (imageUploadBusy) {
      imageUploadError = 'Дождись завершения загрузки изображения.'
      return
    }
    if (photoCopy.isUnfinished) {
      copyLeave = () => void requestSwitch(action)
      return
    }
    if (!hasUnsavedWork) {
      runPendingAction(action)
      return
    }
    clearAutosaveTimer()
    pendingAction = action
  }

  function runPendingAction(action: PendingAction) {
    if (action.type === 'tab') applySelectTab(action.tab)
    else if (action.type === 'entry') applySelectEntry(action.id)
    else if (action.type === 'open-location') {
      applySelectTab('locations')
      applySelectEntry(action.id)
    } else if (action.type === 'create-draft') applyCreateDraft()
    else if (action.type === 'discard-draft') applyDiscardDraft()
    else if (action.type === 'leave') action.proceed()
  }

  function selectTab(tab: EditorTab) {
    if (tab === selectedTab && !formOpen) return
    void requestSwitch({ type: 'tab', tab })
  }

  function createDraft() {
    if (!CREATE_LABELS[selectedTab]) return
    if (isNewDraft && !hasUnsavedWork) return
    void requestSwitch({ type: 'create-draft' })
  }

  function selectEntry(id: string) {
    if (!data) return
    if (id === selectedId && !draftOpen) return
    void requestSwitch({ type: 'entry', id })
  }

  function openSceneLocation() {
    if (!locationId) return
    void requestSwitch({ type: 'open-location', id: locationId })
  }

  function discardDraft() {
    if (!formOpen) return
    void requestSwitch({ type: 'discard-draft' })
  }

  // ---------- saving ----------
  async function persistSnapshot(snapshot: FormSnapshot): Promise<void> {
    if (selectedTab === 'locations') {
      const saved = selectedId
        ? await updateLocation(supabase, selectedId, { title: snapshot.title.trim() })
        : await createLocation(supabase, snapshot.title.trim())
      selectedId = saved.id
      draftOpen = false
      // The locations form keeps its own id in locationId (see loadEntryFields), or it never stops being dirty
      locationId = saved.id
      upsertLocationInData(saved)
      savedSnapshot = { ...snapshot, title: saved.title, locationId: saved.id }
      return
    }

    if (selectedTab === 'npcs') {
      const prev = savedSnapshot
      const entityChanged =
        selectedId === null ||
        !prev ||
        snapshot.title.trim() !== prev.title.trim() ||
        snapshot.alias.trim() !== prev.alias.trim() ||
        snapshot.occupation.trim() !== prev.occupation.trim() ||
        snapshot.stats.sleep !== prev.stats.sleep ||
        snapshot.stats.hunger !== prev.stats.hunger ||
        snapshot.stats.physical !== prev.stats.physical ||
        snapshot.stats.mental !== prev.stats.mental
      const notesChanged =
        selectedId === null ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (entityChanged) {
        const wasNew = selectedId === null
        const saved = await saveSceneEditorNpc(supabase, selectedId, {
          name: snapshot.title.trim(),
          alias: snapshot.alias.trim(),
          occupation: snapshot.occupation.trim(),
          ...snapshot.stats,
        })
        selectedId = saved.id
        draftOpen = false
        upsertNpcInData(saved)
        savedSnapshot = {
          ...(savedSnapshot ?? snapshot),
          title: saved.name,
          alias: saved.alias,
          occupation: saved.occupation,
          stats: { sleep: saved.sleep, hunger: saved.hunger, physical: saved.physical, mental: saved.mental },
          masterNotes: wasNew ? '' : (prev?.masterNotes ?? ''),
        }
      }

      if (notesChanged && selectedId) {
        await saveSceneEditorNpcNotes(supabase, selectedId, snapshot.masterNotes)
        if (data) {
          const nextNotes = new Map(data.npcNotes)
          nextNotes.set(selectedId, snapshot.masterNotes)
          data = { ...data, npcNotes: nextNotes }
        }
        savedSnapshot = { ...(savedSnapshot ?? snapshot), masterNotes: snapshot.masterNotes }
        if (masterNotes === snapshot.masterNotes) notesSaved.show()
      }
      return
    }

    if (selectedTab === 'scenes') {
      const prev = savedSnapshot
      const entityChanged =
        selectedId === null ||
        !prev ||
        snapshot.title.trim() !== prev.title.trim() ||
        snapshot.locationId !== prev.locationId ||
        snapshot.selectedMapId !== prev.selectedMapId ||
        snapshot.mapHidden !== prev.mapHidden ||
        snapshot.sceneLineText !== prev.sceneLineText
      const notesChanged =
        selectedId === null ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (entityChanged) {
        const wasNew = selectedId === null
        const values = {
          title: snapshot.title.trim(),
          location_id: snapshot.locationId,
          selected_map_id: snapshot.selectedMapId || null,
          map_hidden: snapshot.mapHidden,
          scene_line_text: snapshot.sceneLineText,
        }
        const saved = selectedId
          ? await updateSceneEditorScene(supabase, selectedId, values)
          : await createSceneEditorScene(supabase, values)
        selectedId = saved.id
        draftOpen = false
        upsertSceneInData(saved)
        savedSnapshot = {
          ...(savedSnapshot ?? snapshot),
          title: saved.title,
          locationId: saved.location_id ?? '',
          selectedMapId: saved.selected_map_id ?? '',
          mapHidden: saved.map_hidden,
          sceneLineText: saved.scene_line_text,
          masterNotes: wasNew ? '' : (prev?.masterNotes ?? ''),
        }
      }

      if (notesChanged && selectedId) {
        await saveSceneEditorSceneNotes(supabase, selectedId, snapshot.masterNotes)
        if (data) {
          const nextNotes = new Map(data.sceneNotes)
          nextNotes.set(selectedId, snapshot.masterNotes)
          data = { ...data, sceneNotes: nextNotes }
        }
        savedSnapshot = { ...(savedSnapshot ?? snapshot), masterNotes: snapshot.masterNotes }
        if (masterNotes === snapshot.masterNotes) notesSaved.show()
      }
    }
  }

  async function runSaveLoop(): Promise<boolean> {
    saving = true
    saveError = false
    errorMessage = ''
    saveStatus = 'Сохранение…'

    try {
      do {
        saveQueued = false
        const snapshot = captureSnapshot()
        if (savedSnapshot && areSnapshotsEqual(snapshot, savedSnapshot)) continue
        await persistSnapshot(snapshot)
      } while (saveQueued || (isDirty && canSave))

      const refreshed = await reloadData({ preserveForm: true })
      if (refreshed && !isDirty && !saveError) {
        saveStatus = 'Все изменения сохранены'
        lastSavedAt = new Date()
      }
      return true
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      saveStatus = 'Ошибка сохранения'
      saveError = true
      return false
    } finally {
      saving = false
    }
  }

  async function saveChanges(): Promise<boolean> {
    clearAutosaveTimer()
    if (!formOpen || readOnly) return true
    if (!canSave) {
      if (!hasTitle) {
        errorMessage =
          selectedTab === 'npcs' ? 'Укажи ФИО или кличку NPC перед сохранением.' : 'Укажи название перед сохранением.'
        titleError = true
      } else if (selectedTab === 'scenes' && !locationId) errorMessage = 'Сначала создай или выбери локацию.'
      else if (selectedTab === 'npcs' && !npcStatsValid) {
        errorMessage = 'Показатели NPC должны быть целыми числами от 1 до 10.'
      }
      saveStatus = 'Ошибка сохранения'
      saveError = true
      return false
    }

    if (activeSavePromise) {
      saveQueued = true
      return activeSavePromise
    }

    activeSavePromise = runSaveLoop()
    try {
      return await activeSavePromise
    } finally {
      activeSavePromise = null
    }
  }

  function handleFieldInput() {
    clearAutosaveTimer()
    if (masterNotes !== savedSnapshot?.masterNotes) notesSaved.hide()
    saveError = false
    if (hasTitle) titleError = false
    errorMessage = ''
    if (!isDirty) {
      if (!saving) saveStatus = 'Все изменения сохранены'
      return
    }
    if (!saving) saveStatus = 'Есть несохранённые изменения'
    // Existing entries autosave; new drafts wait for explicit save so partial forms are not inserted prematurely
    if (selectedId && canSave) {
      autosaveTimer = setTimeout(() => {
        void saveChanges()
      }, AUTOSAVE_DELAY_MS)
    }
  }

  function handleFieldBlur(event: FocusEvent) {
    const nextTarget = event.relatedTarget as HTMLElement | null
    if (nextTarget?.closest('[data-no-blur-save="true"]')) return
    if (selectedId && isDirty && canSave) void saveChanges()
  }

  function handleLocationChange() {
    selectedMapId = getFirstMapId(data, locationId)
    showNewMapOnTable()
    handleDiscreteChange()
  }

  function selectSceneMap(mapId: string) {
    if (selectedMapId === mapId) return
    selectedMapId = mapId
    showNewMapOnTable()
    handleDiscreteChange()
  }

  // On the table the hidden map is behind: the new one is chosen to be seen. A scene in preparation keeps the choice.
  function showNewMapOnTable() {
    if (selectedScene?.status === 'active') mapHidden = false
  }

  function handleDiscreteChange() {
    clearAutosaveTimer()
    saveError = false
    errorMessage = ''
    if (selectedId && canSave && isDirty) void saveChanges()
    else if (isDirty) saveStatus = 'Есть несохранённые изменения'
  }

  // ---------- leave dialog ----------
  async function confirmSaveAndProceed() {
    if (!pendingAction || confirmSaving || imageUploadBusy) return
    const action = pendingAction
    confirmSaving = true
    try {
      const saved = await saveChanges()
      if (!saved) {
        pendingAction = null
        return
      }
      pendingAction = null
      if (action.type !== 'discard-draft') runPendingAction(action)
    } finally {
      confirmSaving = false
    }
  }

  function confirmDiscardAndProceed() {
    // A running save would write the old snapshot and selection back after the discard
    if (!pendingAction || confirmSaving || saving || imageUploadBusy) return
    const action = pendingAction
    pendingAction = null
    applyDiscardDraft()
    // Leaving the editor (link, Back, logout) stays here after a discard; switches inside the editor go on
    if (action.type !== 'discard-draft' && action.type !== 'leave') runPendingAction(action)
  }

  function cancelPendingAction() {
    if (confirmSaving) return
    pendingAction = null
  }

  // ---------- scene lifecycle and deletion ----------
  async function startSelectedScene() {
    if (!selectedScene || selectedScene.status !== 'ready' || saving || imageUploadBusy) return
    if (isDirty) {
      const saved = await saveChanges()
      if (!saved) return
    }
    saving = true
    errorMessage = ''
    try {
      const sceneId = selectedScene.id
      await startSceneEditorScene(supabase, sceneId)
      upsertSceneInData({ ...selectedScene, status: 'active' })
      const refreshed = await reloadData({ preserveForm: true })
      if (refreshed) saveStatus = 'Сцена запущена'
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      saveStatus = 'Не удалось запустить сцену'
    } finally {
      saving = false
    }
  }

  async function restoreSelectedScene() {
    if (!selectedScene || selectedScene.status !== 'completed' || saving || imageUploadBusy) return
    saving = true
    errorMessage = ''
    try {
      const sceneId = selectedScene.id
      await restoreSceneEditorScene(supabase, sceneId)
      upsertSceneInData({ ...selectedScene, status: 'active', completed_at: null })
      applySelectTab('scenes')
      applySelectEntry(sceneId)
      const refreshed = await reloadData({ preserveForm: true })
      if (refreshed) saveStatus = 'Сцена восстановлена на стол'
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      saveStatus = 'Не удалось восстановить сцену'
    } finally {
      saving = false
    }
  }

  function photoCopied(photo: SceneEditorPhoto) {
    upsertPhotoInData(photo)
  }

  function copySelectedScene() {
    const source = selectedScene
    if (!source || source.status === 'active' || saving || imageUploadBusy || photoCopy.running || copyRequest) return
    if (photoCopy.isUnfinished) {
      copyLeave = copySelectedScene
      return
    }
    copyRequest = createCopy(source).finally(() => (copyRequest = null))
  }

  async function createCopy(source: SceneEditorScene) {
    copyError = ''
    if (isDirty && !(await saveChanges())) {
      copyError = 'Копия не создана: сначала нужно сохранить правки.'
      return
    }
    await metadataQueue
    saving = true
    const photos = (data?.photos ?? []).filter((photo) => photo.scene_id === source.id)
    try {
      const copy = await copySceneEditorScene(supabase, source.id, source.location_id ? undefined : copyLocationId)
      await reloadData({ preserveForm: true })
      void photoCopy.start(copy.sceneId, photos, photoCopied)
      saving = false
      // Typed while the copy was being created: it belongs to the source
      if (isDirty && !(await saveChanges())) {
        copyError = 'Копия создана, она в списке готовых сцен. Правки этой сцены не сохранились.'
        return
      }
      applySelectTab('scenes')
      applySelectEntry(copy.sceneId)
      saveStatus = 'Копия создана'
      const missing = [
        ...copy.missingNpcs.map((name) => `NPC «${name}»`),
        ...(copy.missingMap ? [`карта «${copy.missingMap}»`] : []),
      ]
      if (missing.length)
        copyNotice = { sceneId: copy.sceneId, text: `Удалены и не попали в копию: ${missing.join(', ')}.` }
    } catch (error) {
      console.error(error)
      copyError = getErrorMessage(error)
    } finally {
      saving = false
    }
  }

  function leaveUnfinishedCopy() {
    const proceed = copyLeave
    copyLeave = null
    photoCopy.abandon()
    proceed?.()
  }

  async function returnToMaterials() {
    const id = selectedId
    if (!id || saving) return
    saving = true
    errorMessage = ''
    try {
      await setLocationInMaterials(supabase, id, true)
      await reloadData({ preserveForm: true })
      markSaved('Локация вернулась в материалы')
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
    } finally {
      saving = false
    }
  }

  // The first press arms the button for a few seconds, the second one deletes
  function requestDelete() {
    if (!selectedId || deleteBlockedReason || saving || imageUploadBusy) return
    if (!deleteArmed) {
      deleteArmed = true
      clearTimeout(deleteArmTimer)
      deleteArmTimer = setTimeout(() => (deleteArmed = false), DELETE_CONFIRM_MS)
      return
    }
    disarmDelete()
    void deleteSelectedEntry()
  }

  async function deleteSelectedEntry() {
    if (!data || !selectedId || saving || imageUploadBusy) return
    const deletedId = selectedId
    const tab = selectedTab
    clearAutosaveTimer()
    saving = true
    errorMessage = ''
    let filesLeft = false
    try {
      await metadataQueue
      if (tab === 'scenes' || tab === 'history') {
        const history = historyViews.get(deletedId)
        const held = {
          mapPath: history?.map?.storagePath || null,
          portraitPaths: (history?.npcs ?? []).flatMap((npc) => npc.portraitPath ?? []),
        }
        await deleteSceneEditorScene(supabase, deletedId)
        filesLeft = !(await removeDeletedSceneFiles(supabase, deletedId, held))
        data = { ...data, scenes: data.scenes.filter((scene) => scene.id !== deletedId) }
      } else if (tab === 'locations') {
        const maps = data.maps.filter((map) => map.location_id === deletedId)
        const photos = data.locationPhotos.filter((photo) => photo.location_id === deletedId)
        await deleteLocation(supabase, deletedId)
        data = {
          ...data,
          locations: data.locations.filter((location) => location.id !== deletedId),
          maps: data.maps.filter((map) => map.location_id !== deletedId),
          locationPhotos: data.locationPhotos.filter((photo) => photo.location_id !== deletedId),
        }
        for (const map of maps) {
          revokeAssetPreview('location-maps', map.storage_path)
          if (!(await cleanupUploadedAsset('location-maps', map.storage_path))) filesLeft = true
        }
        for (const photo of photos) {
          if (!(await cleanupUploadedAsset('location-photos', photo.storage_path))) filesLeft = true
        }
      } else {
        const portraitPath = data.npcs.find((npc) => npc.id === deletedId)?.portrait_path
        await deleteSceneEditorNpc(supabase, deletedId)
        data = { ...data, npcs: data.npcs.filter((npc) => npc.id !== deletedId) }
        if (portraitPath) {
          revokeAssetPreview('portraits', portraitPath)
          if (!(await cleanupUploadedAsset('portraits', portraitPath))) filesLeft = true
        }
      }
      selectedId = null
      draftOpen = false
      savedSnapshot = null
      clearFields()
      await reloadData({ preserveForm: false })
      if (filesLeft) errorMessage = 'Запись удалена, но часть файлов не удалось удалить из хранилища.'
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
    } finally {
      saving = false
    }
  }
</script>

<section class="scene-editor-screen" data-testid="scene-editor-screen" aria-label="Редактор сцен">
  <SceneEditorNavigator
    {tabs}
    {selectedTab}
    {activeTab}
    {isNewDraft}
    draftTitle={title}
    loadState={data ? 'ready' : loading ? 'loading' : 'error'}
    bind:searchQuery
    bind:locationFilter
    locations={filterLocations}
    {entries}
    totalCount={allEntries.length}
    {selectedId}
    onSelectTab={selectTab}
    onSelectEntry={selectEntry}
    onCreateDraft={createDraft}
  />

  <div
    class="scene-editor-workspace scene-editor-scroll"
    id="scene-editor-workspace"
    data-testid="scene-editor-workspace"
    data-tab={selectedTab}
    role="tabpanel"
    aria-labelledby="scene-editor-tab-{selectedTab}"
    tabindex="-1"
  >
    {#if formOpen && selectedTab === 'scenes'}
      {#if copyNotice?.sceneId === selectedId}
        <NoticeBox tone="info" role="status" data-testid="scene-editor-copy-notice">{copyNotice?.text}</NoticeBox>
      {/if}
      {#if photoCopy.sceneId === selectedId && photoCopy.running}
        <NoticeBox tone="info" icon="spinner" role="status" data-testid="scene-editor-photo-copy" data-status="running">
          Копируем фото: {photoCopy.done} из {photoCopy.total}
        </NoticeBox>
      {:else if photoCopy.sceneId === selectedId && photoCopy.failed.length}
        <NoticeBox role="alert" data-testid="scene-editor-photo-copy" data-status="failed">
          Не скопировалось {photoCopy.failed.length} фото. Сцену можно запустить и без них.
          {#snippet actions()}
            <SecondaryButton
              data-testid="scene-editor-photo-copy-retry"
              onclick={() => void photoCopy.retry(photoCopied)}
            >
              Повторить
            </SecondaryButton>
          {/snippet}
        </NoticeBox>
      {/if}
      <SceneEditorSceneForm
        bind:title
        bind:locationId
        {selectedMapId}
        bind:mapHidden
        bind:sceneLineText
        bind:masterNotes
        notesSaved={notesSaved.visible}
        locations={locationOptions}
        locationTitle={locationTitles.get(locationId) ?? ''}
        maps={mapItems}
        photos={photoItems}
        locationPhotoCount={currentLocationPhotos.length}
        npcs={npcOptions}
        isPersisted={selectedId !== null}
        isActive={selectedScene?.status === 'active'}
        {titleError}
        imageBusy={imageUploadBusy}
        imageError={imageUploadError}
        {npcBusy}
        onFieldInput={handleFieldInput}
        onFieldBlur={handleFieldBlur}
        onLocationChange={handleLocationChange}
        onSelectMap={selectSceneMap}
        onOpenLocation={openSceneLocation}
        onPhotoFiles={uploadImages}
        onUploadRejected={(message) => (imageUploadError = message)}
        onSavePhotoCaption={(photoId, caption) => updateSceneEditorPhotoMetadata(photoId, { caption })}
        onTogglePhoto={(photoId, hidden) => updateSceneEditorPhotoMetadata(photoId, { hidden })}
        onDeletePhoto={removeSceneEditorPhoto}
        onMovePhoto={(photoId) => void movePhotoToLocation(photoId)}
        onToggleNpc={toggleSceneNpc}
      />
    {:else if formOpen && selectedTab === 'locations'}
      <SceneEditorLocationForm
        bind:title
        isPersisted={selectedId !== null}
        {usageLine}
        {titleError}
        liveSceneTitle={activeScene && activeScene.location_id === selectedId ? activeScene.title : ''}
        isInMaterials={!selectedId || (data?.materials.get(selectedId)?.is_in_materials ?? true)}
        onReturnToMaterials={returnToMaterials}
        maps={mapItems}
        imageBusy={imageUploadBusy}
        imageError={imageUploadError}
        onFieldInput={handleFieldInput}
        onFieldBlur={handleFieldBlur}
        onMapFiles={uploadImages}
        onUploadRejected={(message) => (imageUploadError = message)}
        onSaveMapLabel={saveMapLabel}
        onMoveMap={moveMap}
        onDeleteMap={removeSceneEditorMap}
        onDrawMap={(mapId) => void openMapEditor(mapId)}
      />
    {:else if formOpen && selectedTab === 'npcs'}
      <SceneEditorNpcForm
        bind:title
        bind:alias
        bind:occupation
        bind:masterNotes
        notesSaved={notesSaved.visible}
        bind:stats
        isPersisted={selectedId !== null}
        usageLine={currentNpc && !currentNpc.revealed ? `${usageLine} · скрыт от игроков` : usageLine}
        {titleError}
        {portraitPreviewUrl}
        portraitExists={!!currentNpc?.portrait_path}
        bind:imageFile={selectedImageFile}
        imageBusy={imageUploadBusy}
        imageError={imageUploadError}
        onFieldInput={handleFieldInput}
        onFieldBlur={handleFieldBlur}
        onStatChange={handleDiscreteChange}
        onPortraitSelect={(file) => void uploadSelectedImage(file)}
        onRemovePortrait={removeNpcPortrait}
      />
    {:else if formOpen && selectedTab === 'history' && selectedScene}
      <SceneEditorHistoryView
        {title}
        completedAt={formatLongDate(selectedScene.completed_at)}
        locationTitle={historyView?.locationTitle || (locationTitles.get(locationId) ?? 'без локации')}
        finalMap={historyMap}
        npcs={historyNpcs}
        photos={historyPhotos}
        sceneLineText={historyLineText}
        masterNotes={historyNotes}
      />
    {:else}
      <div class="scene-editor-workspace-empty" data-testid="scene-editor-workspace-empty">
        <span class="scene-editor-workspace-empty-mark" aria-hidden="true">///</span>
        <BlockTitle>
          {selectedTab === 'history' ? 'Завершённые сцены' : `Раздел «${activeTab.label}»`}
        </BlockTitle>
        <StatusMessage>
          {#if selectedTab === 'history'}
            Выбери сцену слева, чтобы посмотреть, как она закончилась, и вернуть её на стол.
          {:else if !data}
            Записи появятся слева, когда загрузятся.
          {:else}
            Выбери запись слева или начни новую.
          {/if}
        </StatusMessage>
        {#if data && activeTab.createLabel}
          <SecondaryButton data-testid="scene-editor-empty-create-button" onclick={createDraft}>
            <Icon name="plus" />{activeTab.createLabel}
          </SecondaryButton>
        {/if}
      </div>
    {/if}
  </div>

  <SceneEditorSummary
    heading={selectedTab === 'history' ? 'Снимок' : 'Сводка'}
    status={summaryStatus}
    composition={summaryComposition}
    preview={summaryPreview}
    usage={summaryUsage}
    save={saveIndicator}
    {canSave}
    busy={saving || imageUploadBusy}
    showDelete={!!selectedId}
    {deleteBlockedReason}
    {deleteArmed}
    deleteWarning={selectedTab === 'locations' && usageItems.length
      ? 'Завершённые сцены с этой локацией нельзя будет восстановить.'
      : ''}
    action={summaryAction}
    copy={summaryCopy}
    bind:copyLocationId
    locations={locationOptions}
    showTableLink={selectedTab === 'scenes' && selectedScene?.status === 'active'}
    discardLabel={formOpen && !readOnly && (isNewDraft || isDirty)
      ? isNewDraft
        ? 'Отменить черновик'
        : 'Отменить изменения'
      : ''}
    onSave={saveChanges}
    onDelete={requestDelete}
    onStart={startSelectedScene}
    onRestore={restoreSelectedScene}
    onCopy={copySelectedScene}
    onOpenLocations={() => selectTab('locations')}
    onDiscard={discardDraft}
  />

  {#if loading || errorMessage}
    <div class="scene-editor-feedback" data-testid="scene-editor-feedback" role={errorMessage ? 'alert' : 'status'}>
      <span>{errorMessage || 'Загружаем данные…'}</span>
      {#if errorMessage}
        <SecondaryButton
          data-testid="scene-editor-retry-button"
          onclick={() => reloadData({ preserveForm: isDirty || formOpen })}
        >
          Повторить
        </SecondaryButton>
      {/if}
    </div>
  {/if}

  {#if copyLeave}
    <div
      class="scene-editor-confirm-overlay"
      data-testid="scene-editor-copy-leave"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="scene-editor-copy-leave-title"
      aria-describedby="scene-editor-copy-leave-text"
    >
      <DialogPanel class="scene-editor-confirm-panel">
        <h2 id="scene-editor-copy-leave-title" class="dialog-title">Не все фото скопированы</h2>
        <p id="scene-editor-copy-leave-text" class="dialog-text">
          Если уйти сейчас, недостающие фото придётся загрузить в копию вручную.
        </p>
        <div class="scene-editor-confirm-actions">
          <PrimaryButton data-testid="scene-editor-copy-leave-stay" onclick={() => (copyLeave = null)}>
            <span>Остаться</span>
          </PrimaryButton>
          <SecondaryButton data-testid="scene-editor-copy-leave-go" onclick={leaveUnfinishedCopy}>Уйти</SecondaryButton>
        </div>
      </DialogPanel>
    </div>
  {/if}

  {#if pendingAction}
    <div
      class="scene-editor-confirm-overlay"
      data-testid="scene-editor-confirm-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="scene-editor-confirm-title"
      aria-describedby="scene-editor-confirm-text"
    >
      <DialogPanel err={saveError} class="scene-editor-confirm-panel">
        <button
          class="scene-editor-confirm-close"
          data-testid="scene-editor-confirm-cancel"
          type="button"
          aria-label="Остаться в редакторе"
          title="Остаться"
          disabled={confirmSaving}
          onclick={cancelPendingAction}
        >
          <Icon name="close" />
        </button>
        <h2 id="scene-editor-confirm-title" class="dialog-title">Изменения не сохранены</h2>
        <p id="scene-editor-confirm-text" class="dialog-text">
          {#if imageUploadBusy}
            Дождись, пока загрузится изображение.
          {:else if saveError}
            Последнее сохранение не прошло. Сохранить ещё раз или отменить правки?
          {:else if saving}
            Изменения ещё сохраняются. Дождаться сохранения и перейти?
          {:else if pendingAction.type === 'leave'}
            Сохранить правки, прежде чем уйти из редактора?
          {:else}
            Сохранить правки, прежде чем переключиться?
          {/if}
        </p>
        {#if pendingChanges.length}
          <ul class="scene-editor-confirm-list" data-testid="scene-editor-confirm-list">
            {#each pendingChanges as change (change)}<li>{change}</li>{/each}
          </ul>
        {/if}
        <div class="scene-editor-confirm-actions">
          <PrimaryButton
            data-testid="scene-editor-confirm-save"
            size="medium"
            loading={confirmSaving}
            disabled={confirmSaving || imageUploadBusy}
            onclick={confirmSaveAndProceed}
          >
            <span>Сохранить</span>
          </PrimaryButton>
          <SecondaryButton
            data-testid="scene-editor-confirm-discard"
            disabled={confirmSaving || saving || imageUploadBusy}
            onclick={confirmDiscardAndProceed}
          >
            Отменить изменения
          </SecondaryButton>
        </div>
      </DialogPanel>
    </div>
  {/if}

  {#if drawnMap && selectedTab === 'locations' && selectedId}
    <MapEditor
      locationId={selectedId}
      locationTitle={title}
      map={drawnMap === 'new' ? null : drawnMap}
      maps={currentLocationMaps}
      onsaved={takeDrawnMap}
      onclose={() => (drawnMap = null)}
    />
  {/if}
</section>

<style>
  .scene-editor-workspace {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: -4px;
    padding: 4px;
    outline: none;
  }

  .scene-editor-workspace-empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 32px;
    background: var(--surface-panel);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 20%, transparent);
    text-align: center;

    :global(.status-message) {
      max-width: 360px;
    }
  }

  .scene-editor-workspace-empty-mark {
    color: var(--red-mid);
    font: 600 22px/1 var(--font-mono);
    letter-spacing: 0.2em;
  }

  .scene-editor-confirm-overlay {
    position: fixed;
    z-index: 8;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 80%, transparent);

    :global(.scene-editor-confirm-panel) {
      align-items: stretch;
      text-align: left;
    }

    :global(.scene-editor-confirm-panel .dialog-title) {
      padding-right: 40px;
      text-align: left;
    }
  }

  .scene-editor-confirm-close {
    position: absolute;
    z-index: 2;
    top: 16px;
    right: 16px;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-2) 25%, transparent);
    color: var(--text);
    cursor: pointer;
    transition:
      box-shadow 0.2s,
      color 0.2s;
  }

  .scene-editor-confirm-close::after {
    position: absolute;
    inset: -6px;
    content: '';
  }

  .scene-editor-confirm-close:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .scene-editor-confirm-list {
    margin: 0;
    padding: 12px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    font: 400 13px/1.6 var(--font-mono);
    list-style: none;

    li::before {
      color: var(--text-muted);
      content: '— ';
    }
  }

  .scene-editor-confirm-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  @media (hover: hover) {
    .scene-editor-confirm-close:hover:not(:disabled) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

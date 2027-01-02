<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { onMount, untrack } from 'svelte'
  import './scene-editor.css'
  import SceneEditorNavigator from './SceneEditorNavigator.svelte'
  import SceneEditorSceneForm from './SceneEditorSceneForm.svelte'
  import SceneEditorNpcForm from './SceneEditorNpcForm.svelte'
  import SceneEditorHistoryView from './SceneEditorHistoryView.svelte'
  import type { SaveState } from '../../ui/save-state.ts'
  import SceneStartDialog, {
    askBeforeSceneStart,
    MAP_LEFT_HIDDEN,
    type SceneStartQuestion,
  } from '../table/SceneStartDialog.svelte'
  import SceneEditorSummary from './SceneEditorSummary.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { characterDisplayName as npcDisplayName } from '../characters/display-name.ts'
  import { openNpcCharacter } from '../characters/requested-character.ts'
  import { editorPlace, type EditorPlace } from './editor-place.svelte.ts'
  import { readHistorySnapshot } from './history-snapshot.ts'
  import { ScenePhotoCopy } from './scene-photo-copy.svelte.ts'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import ConnectionWait from '../../ui/ConnectionWait.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import LeaveDialog from '../../ui/LeaveDialog.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { SavedNotice } from '../../ui/saved-notice.svelte.ts'
  import { router } from '../../router/router.svelte.ts'
  import { readFile, recall, startKeeping } from '../../stores/last-read.ts'
  import { supabase } from '../../supabase/client.ts'
  import { openViewAs } from '../../view-as/view-as.ts'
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
    createSceneEditorNpc,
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
  import { setLocationMapOpen } from '../../repositories/locations.ts'
  import { moveScenePhotoToLocation, setLocationPhotoOpen } from '../../repositories/location-photos.ts'
  import { nextOrder } from '../../repositories/locations.ts'
  import { AppError, isWriteRefused } from '../../supabase/errors.ts'
  import { areNpcStatsValid, type NpcStats } from './validation.ts'
  import { copyFields, FIELD_GROUPS, isGroupEqual, mergeForm, type FormField } from './form-merge.ts'
  import { ImageProcessingError, prepareImage } from './image-processing.ts'
  import { resetSceneEditorTableStatus, sceneEditorTableStatus } from './table-status.svelte.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import {
    describeScenePlayers,
    hasPlayers,
    outsidersOf,
    toPlayerList,
    type PlayerList,
  } from '../table/scene-players.ts'
  import { tableState } from '../../stores/table-state.svelte.ts'
  import { countLabel, formatLongDate, formatRelativeTime, formatShortDate } from './format.ts'
  import type {
    EditorTab,
    EditorTabItem,
    FormSnapshot,
    MapItem,
    NavigatorEntry,
    NpcOption,
    PhotoItem,
    SceneStatus,
    SummaryAction,
    SummaryCopy,
    SummaryPreview,
    SummaryStatus,
    SummaryUsage,
    UsageItem,
  } from './types.ts'

  type PendingAction =
    | { type: 'tab'; tab: EditorTab }
    | { type: 'entry'; id: string }
    | { type: 'create-draft' }
    | { type: 'discard-draft' }
    | { type: 'leave'; proceed: () => void }

  const AUTOSAVE_DELAY_MS = 500
  type HeldField = 'title' | 'sceneLineText'
  const DELETE_CONFIRM_MS = 4000
  const DEFAULT_STATS: NpcStats = { sleep: 10, hunger: 10, physical: 10, mental: 10 }
  const PHOTO_IMAGE_LIMIT = { maxBytes: 51_200, maxDimension: 1920 }
  const MAP_FORMS: [string, string, string] = ['карта', 'карты', 'карт']
  const SCENE_FORMS: [string, string, string] = ['сцена', 'сцены', 'сцен']
  const CREATE_LABELS: Partial<Record<EditorTab, string>> = {
    scenes: 'Новая сцена',
    npcs: 'Новый NPC',
  }
  const FIELD_NAMES: Record<keyof FormSnapshot, string> = {
    title: 'название',
    alias: 'кличка',
    sceneLineText: 'строка сцены',
    masterNotes: 'заметки мастера',
    locationId: 'локация',
    selectedMapId: 'стартовая карта',
    playerIds: 'кто играет',
    stats: 'показатели',
  }

  let data = $state<SceneEditorData | null>(null)
  // The entry to open again after another section, once the data is read
  let placeToRestore: EditorPlace | null = editorPlace.current
  let selectedTab = $state<EditorTab>(placeToRestore?.tab ?? 'scenes')
  let selectedId = $state<string | null>(null)
  let draftOpen = $state(false)
  let searchQuery = $state('')
  let locationFilter = $state('')
  let title = $state('')
  let alias = $state('')
  let sceneLineText = $state('')
  let masterNotes = $state('')
  const notesSaved = new SavedNotice()
  let locationId = $state('')
  let selectedMapId = $state('')
  let playerIds = $state.raw<PlayerList>(null)
  let stats = $state<NpcStats>({ ...DEFAULT_STATS })
  let savedSnapshot = $state<FormSnapshot | null>(null)
  // Differs from every map and from «no map»
  const MAP_NOT_OPENED = 'not-opened'
  let loading = $state(true)
  let retrying = $state(false)
  let saving = $state(false)
  let saveError = $state(false)
  // Players read the title and the line of the scene on the table: what is being typed there waits until the master
  // leaves the field, even when something else is saved meanwhile
  let heldField = $state<HeldField | null>(null)
  // Changed here and on another device meanwhile: not sent until the master presses «Сохранить»
  let conflicts = $state<FormField[]>([])
  // The connection was lost: before anything is sent, the entry is compared with what the server has now
  let isStale = false
  // What went to the server last: its answer may be lost
  let sentSnapshot: FormSnapshot | null = null
  let titleError = $state(false)
  let errorMessage = $state('')
  let pendingAction = $state<PendingAction | null>(null)
  let confirmSaving = $state(false)
  let deleteArmed = $state(false)
  let deleteArmTimer: ReturnType<typeof setTimeout> | undefined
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
  // Caption and visibility saves run one after another without locking the editor
  let metadataQueue: Promise<void> = Promise.resolve()
  let metadataSavesPending = $state(0)
  let assetPreviewUrls = $state<Record<string, string>>({})
  const assetPreviewRequests = new Map<string, Promise<void>>()
  let isDestroyed = false

  let autosaveTimer: ReturnType<typeof setTimeout> | undefined
  let activeSavePromise: Promise<boolean> | null = null
  let loadVersion = 0
  // Grows with every change put into the lists by hand: a read that began before it is out of date
  let dataVersion = 0

  // ---------- derived data ----------
  // No counts until the data is read: a zero would look like lost scenes
  const tabs = $derived<EditorTabItem[]>([
    {
      id: 'scenes',
      label: 'Сцены',
      count: data?.scenes.filter((scene) => scene.status !== 'completed').length,
      createLabel: CREATE_LABELS.scenes,
    },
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
    formOpen &&
      !readOnly &&
      hasTitle &&
      (selectedTab !== 'scenes' || (!!locationId && hasPlayers(playerIds))) &&
      npcStatsValid,
  )
  // A photo shows the place better than its plan. Both lists come in their order
  const locationCovers = $derived.by(() => {
    const covers = new Map<string, { bucket: SceneEditorAssetBucket; path: string }>()
    const addFirst = (bucket: SceneEditorAssetBucket, files: { location_id: string; storage_path: string }[]) =>
      files.forEach((file) => {
        if (!covers.has(file.location_id)) covers.set(file.location_id, { bucket, path: file.storage_path })
      })
    addFirst('location-photos', data?.locationPhotos ?? [])
    addFirst('location-maps', data?.maps ?? [])
    return covers
  })
  const locationOptions = $derived(
    (data?.locations ?? []).map(({ id, title }) => {
      const cover = locationCovers.get(id)
      return {
        id,
        title,
        coverUrl: cover ? (assetPreviewUrls[getAssetPreviewKey(cover.bucket, cover.path)] ?? null) : null,
      }
    }),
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
    return [
      ...locationOptions,
      ...[...deleted].map((name) => ({ id: `deleted:${name}`, title: `${name} · удалена`, coverUrl: null })),
    ]
  })

  const allEntries = $derived.by<NavigatorEntry[]>(() => {
    if (!data) return []
    const source = data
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
        players: scene.player_ids ? describeScenePlayers(scene.player_ids) : undefined,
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

  const currentLocationMaps = $derived(
    [...(data?.maps ?? [])].filter((map) => map.location_id === locationId).sort((a, b) => a.sort_order - b.sort_order),
  )
  const currentScenePhotos = $derived((data?.photos ?? []).filter((photo) => photo.scene_id === selectedId))
  // Not known yet: nobody to warn about. null is everyone.
  const locationReaders = $derived(data?.locationReaders.has(locationId) ? data.locationReaders.get(locationId)! : [])
  const currentLocationPhotos = $derived(
    (data?.locationPhotos ?? []).filter((photo) => photo.location_id === locationId),
  )
  const currentNpc = $derived(selectedTab === 'npcs' ? (data?.npcs.find((npc) => npc.id === selectedId) ?? null) : null)
  const sceneNpcIds = $derived(
    new Set((data?.sceneNpcs ?? []).filter((row) => row.scene_id === selectedId).map((row) => row.npc_id)),
  )

  const ambushNpcIds = $derived(
    new Set((data?.ambushes ?? []).filter((row) => row.scene_id === selectedId).map((row) => row.npc_id)),
  )

  const mapItems = $derived<MapItem[]>(
    currentLocationMaps.map((map, index) => ({
      id: map.id,
      number: index + 1,
      label: map.label,
      previewUrl: assetPreviewUrls[`location-maps:${map.storage_path}`] ?? null,
      hidden: !map.is_open_to_players,
    })),
  )
  const locationPhotoItems = $derived(
    currentLocationPhotos.map((photo) => ({
      id: photo.id,
      caption: photo.caption,
      previewUrl: assetPreviewUrls[`location-photos:${photo.storage_path}`] ?? null,
      hidden: !photo.is_open_to_players,
    })),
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
  // «Задействован в 1 сцене», «… в 3 сценах»
  const SCENE_IN_FORMS: [string, string, string] = ['сцене', 'сценах', 'сценах']
  const usageItems = $derived.by<UsageItem[]>(() => {
    if (!data || !selectedId || selectedTab !== 'npcs') return []
    const sceneIds = new Set(data.sceneNpcs.filter((row) => row.npc_id === selectedId).map((row) => row.scene_id))
    return data.scenes
      .filter((scene) => sceneIds.has(scene.id))
      .map((scene) => ({ id: scene.id, title: scene.title, status: scene.status as SceneStatus }))
  })
  const usageLine = $derived.by(() => {
    if (!selectedId) return 'новый'
    return usageItems.length
      ? `Задействован в ${countLabel(usageItems.length, SCENE_IN_FORMS)}`
      : 'Не задействован в сценах'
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
    if (selectedTab === 'npcs') {
      return `${currentNpc?.occupation || 'род занятий не указан'} · ${countLabel(usageItems.length, SCENE_FORMS)}`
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
    formOpen && selectedTab === 'npcs' ? { label: 'Используется', items: usageItems } : null,
  )
  const saveState = $derived.by<SaveState | null>(() => {
    if (!formOpen || readOnly) return null
    // Captions, visibility of photos and NPCs are saved apart from the form
    if (saving || metadataSavesPending || npcBusy) return 'saving'
    if (isDirty && !canSave) return 'idle'
    if (saveError) return 'error'
    if (isDirty) return 'dirty'
    return isNewDraft ? 'idle' : 'saved'
  })
  const conflictNote = $derived.by(() => {
    if (!conflicts.length) return ''
    const names = conflicts.map((field) => FIELD_NAMES[field]).join(', ')
    return `Изменилось и на другом устройстве: ${names}. Здесь твой вариант, «Сохранить» запишет его поверх.`
  })
  const saveBlockedReason = $derived.by(() => {
    if (conflictNote && canSave) return conflictNote
    if (!formOpen || readOnly || !isDirty || canSave) return ''
    const start = isNewDraft ? 'Чтобы сохранить,' : 'Сохранится, когда'
    if (!hasTitle) {
      const name = selectedTab === 'npcs' ? 'ФИО или кличку' : 'название'
      return `${start} ${isNewDraft ? 'укажи' : 'укажешь'} ${name}.`
    }
    if (selectedTab === 'scenes' && !locationId) return `${start} ${isNewDraft ? 'выбери' : 'выберешь'} локацию.`
    if (selectedTab === 'scenes') return `${start} ${isNewDraft ? 'выбери' : 'выберешь'} хотя бы одного игрока.`
    return 'Показатели должны быть целыми числами от 1 до 10.'
  })
  const deleteBlockedReason = $derived.by(() => {
    if (!data || !selectedId) return ''
    if (photoCopy.running && photoCopy.sceneId === selectedId) return 'Дождись, пока скопируются фото.'
    if (selectedTab === 'scenes' || selectedTab === 'history') {
      return selectedScene?.status === 'active' ? 'Сцена идёт на столе. Сначала заверши её на игровом столе.' : ''
    }
    if (selectedTab === 'npcs' && usageItems.some((item) => item.status !== 'completed')) {
      return 'NPC стоит в готовых или активной сцене. Сначала убери его из них.'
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
      if (key === 'playerIds') return !isGroupEqual([key], current, savedSnapshot!)
      if (key === 'stats') return JSON.stringify(current.stats) !== JSON.stringify(savedSnapshot?.stats)
      const before = savedSnapshot?.[key] as string
      const after = current[key] as string
      return key === 'title' || key === 'alias' ? before.trim() !== after.trim() : before !== after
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
    if (selectedTab === 'scenes') {
      currentLocationPhotos.forEach((photo) => assets.push({ bucket: 'location-photos', path: photo.storage_path }))
    }
    data.npcs.forEach((npc) => {
      if (npc.portrait_path) assets.push({ bucket: 'portraits', path: npc.portrait_path })
    })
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

  // The connection is back. The first reading is onMount's
  const reconnectionsAtStart = auth.reconnections
  $effect(() => {
    if (auth.reconnections !== reconnectionsAtStart)
      untrack(() => {
        if (saveError) errorMessage = ''
        // Reads first, then sends what is still not saved. A new scene or NPC waits for its button.
        // A save that began before the loss may still be waiting for its answer
        void Promise.resolve(activeSavePromise).then(() => {
          if (isDestroyed) return
          if (hasFieldsToSave() && canAutosave()) void saveReadyChanges()
          else void reloadData({ preserveForm: isDirty || formOpen })
        })
      })
  })
  $effect(() => {
    if (auth.connectionError) isStale = true
  })

  // The router's guard: true to leave now, false when proceed runs later or never.
  // keepsForm: the unsaved form goes along and comes back, so there is nothing to ask about it
  function guardLeave(proceed: () => void, { keepsForm = false } = {}): boolean {
    const asksToSave = () => hasUnsavedWork && !keepsForm
    if (copyRequest) {
      void copyRequest.then(() => {
        if (!isDestroyed && guardLeave(proceed, { keepsForm })) proceed()
      })
      return false
    }
    if (photoCopy.isUnfinished) {
      copyLeave = () => {
        if (asksToSave()) pendingAction = { type: 'leave', proceed }
        else proceed()
      }
      return false
    }
    if (!keepsForm && canSaveBeforeLeaving()) {
      void finishSaving().then(() => {
        if (!isDestroyed && guardLeave(proceed)) proceed()
      })
      return false
    }
    if (!asksToSave()) {
      if (!metadataSavesPending) return true
      void metadataQueue.then(proceed)
      return false
    }
    clearAutosaveTimer()
    pendingAction = { type: 'leave', proceed }
    return false
  }

  onMount(() => {
    void reloadData()
    router.setBeforeLeaveGuard((proceed) => guardLeave(proceed))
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

    const request = readFile(bucket, path, () => downloadSceneEditorAsset(supabase, bucket, path))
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

  function loadLocationCovers(ids: string[]) {
    ids.forEach((id) => {
      const cover = locationCovers.get(id)
      if (cover) void ensureAssetPreview(cover.bucket, cover.path)
    })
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
      sceneLineText,
      masterNotes,
      locationId,
      selectedMapId,
      playerIds,
      stats: { ...stats },
    }
  }

  function captureForSave(): FormSnapshot {
    const snapshot = captureSnapshot()
    if (!savedSnapshot) return snapshot
    return copyFields(snapshot, savedSnapshot, heldField ? [heldField, ...conflicts] : conflicts)
  }

  function areSnapshotsEqual(a: FormSnapshot, b: FormSnapshot): boolean {
    return (
      a.title.trim() === b.title.trim() &&
      a.alias.trim() === b.alias.trim() &&
      a.sceneLineText === b.sceneLineText &&
      a.masterNotes === b.masterNotes &&
      a.locationId === b.locationId &&
      a.selectedMapId === b.selectedMapId &&
      isGroupEqual(['playerIds'], a, b) &&
      a.stats.sleep === b.stats.sleep &&
      a.stats.hunger === b.stats.hunger &&
      a.stats.physical === b.stats.physical &&
      a.stats.mental === b.stats.mental
    )
  }

  function getErrorMessage(error: unknown) {
    if (error instanceof AppError) {
      if (error.kind === 'forbidden') return 'Нет прав для работы с редактором.'
      if (error.kind === 'network') return 'Не удалось связаться с сервером.'
      if (error.kind === 'rate-limit') return 'Слишком много запросов. Подожди немного и повтори попытку.'
      if (error.kind === 'not-found' || error.kind === 'server') return error.message
    }
    return 'Произошла непредвиденная ошибка. Проверь данные и повтори попытку.'
  }

  function patchData(changes: Partial<SceneEditorData>) {
    if (!data) return
    dataVersion += 1
    data = { ...data, ...changes }
  }

  function upsertPhotoInData(photo: SceneEditorPhoto) {
    if (!data) return
    const next = data.photos.some((item) => item.id === photo.id)
      ? data.photos.map((item) => (item.id === photo.id ? photo : item))
      : [...data.photos, photo]
    next.sort((a, b) => a.sort_order - b.sort_order)
    patchData({ photos: next })
  }

  function upsertNpcInData(npc: SceneEditorNpc) {
    if (!data) return
    const next = data.npcs.some((item) => item.id === npc.id)
      ? data.npcs.map((item) => (item.id === npc.id ? npc : item))
      : [...data.npcs, npc]
    patchData({ npcs: sortNpcs(next) })
  }

  // The base sorts by ФИО alone, and an NPC with only an alias would come first until it is saved
  function sortNpcs(npcs: SceneEditorNpc[]) {
    return npcs.toSorted(
      (a, b) =>
        npcDisplayName(a).localeCompare(npcDisplayName(b), 'ru', { sensitivity: 'base' }) || a.id.localeCompare(b.id),
    )
  }

  function upsertSceneInData(scene: SceneEditorScene) {
    if (!data) return
    const rest = data.scenes.filter((item) => item.id !== scene.id)
    patchData({ scenes: [scene, ...rest] })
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

    const bucket: SceneEditorAssetBucket = 'scene-photos'
    imageUploadBusy = true
    imageUploadError = ''
    let uploadWarning = ''

    try {
      const preparedFile = await prepareImage(file, PHOTO_IMAGE_LIMIT)
      const extension = preparedFile.type === 'image/webp' ? 'webp' : 'jpg'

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
      } catch (error) {
        if (isWriteRefused(error) && !(await cleanupUploadedAsset(bucket, path)))
          uploadWarning = ORPHANED_UPLOAD_WARNING
        throw error
      }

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
      if (data) patchData({ photos: data.photos.filter((item) => item.id !== photo.id) })
      revokeAssetPreview('scene-photos', photo.storage_path)
      await removeSceneEditorAsset(supabase, 'scene-photos', photo.storage_path)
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
      patchData({
        photos: data.photos.filter((item) => item.id !== photoId),
        locationPhotos: [...data.locationPhotos.filter((item) => item.id !== photoId), moved],
      })
      revokeAssetPreview('scene-photos', photo.storage_path)
      if (!isClean) imageUploadError = 'Фото перенесено, но старый файл не удалось удалить из хранилища.'
    } catch (error) {
      console.error(error)
      imageUploadError = getErrorMessage(error)
      await reloadData({ preserveForm: true })
    } finally {
      imageUploadBusy = false
    }
  }

  // ---------- immediate saves: photo captions and visibility, NPC on the scene ----------
  function queueMetadataSave(save: () => Promise<void>): Promise<void> {
    metadataSavesPending += 1
    metadataQueue = metadataQueue.then(async () => {
      try {
        await save()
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

  // The same in every scene of the location, and saved at once
  function toggleLocationPhoto(photoId: string, isOpen: boolean) {
    return queueMetadataSave(async () => {
      await setLocationPhotoOpen(supabase, photoId, isOpen)
      if (!data) return
      patchData({
        locationPhotos: data.locationPhotos.map((photo) =>
          photo.id === photoId ? { ...photo, is_open_to_players: isOpen } : photo,
        ),
      })
    })
  }

  // The same for a map: «Материалы» and the table show this access too
  function toggleMap(mapId: string, isOpen: boolean) {
    return queueMetadataSave(() => openMap(mapId, isOpen))
  }

  async function openMap(mapId: string, isOpen: boolean) {
    await setLocationMapOpen(supabase, mapId, isOpen)
    if (!data) return
    patchData({ maps: data.maps.map((map) => (map.id === mapId ? { ...map, is_open_to_players: isOpen } : map)) })
  }

  // With ambush players do not see the NPC; for an NPC already in the scene only that changes
  async function toggleSceneNpc(npcId: string, selected: boolean, ambush: boolean) {
    const sceneId = selectedId
    if (!data || !sceneId || npcBusy || selectedTab !== 'scenes') return
    const wasSelected = sceneNpcIds.has(npcId)
    const wasAmbush = ambushNpcIds.has(npcId)
    if (wasSelected === selected && wasAmbush === ambush) return
    // Only this pair: the lists may be read again while the request is on its way
    const applyNpc = (isInScene: boolean, isInAmbush: boolean) => {
      if (!data) return
      const pair = { scene_id: sceneId, npc_id: npcId }
      const withPair = (rows: SceneEditorData['sceneNpcs'], isOn: boolean) => {
        const others = rows.filter((row) => !(row.scene_id === sceneId && row.npc_id === npcId))
        return isOn ? [...others, pair] : others
      }
      patchData({
        sceneNpcs: withPair(data.sceneNpcs, isInScene),
        ambushes: withPair(data.ambushes, isInScene && isInAmbush),
      })
    }
    npcBusy = true
    errorMessage = ''
    applyNpc(selected, ambush)
    try {
      if (!selected) await removeSceneEditorSceneNpc(supabase, sceneId, npcId)
      // Hiding also puts the NPC into the scene
      else if (ambush || wasSelected) await setNpcAmbush(supabase, sceneId, npcId, ambush)
      else await addSceneEditorSceneNpc(supabase, sceneId, npcId)
      applyNpc(selected, ambush)
    } catch (error) {
      console.error(error)
      applyNpc(wasSelected, wasAmbush)
      errorMessage = getErrorMessage(error)
    } finally {
      npcBusy = false
    }
  }

  // ---------- loading and switching ----------
  const LAST_READ_KEY = 'scene-editor'

  function showData(loaded: SceneEditorData, preserveForm: boolean) {
    data = { ...loaded, npcs: sortNpcs(loaded.npcs) }
    if (!preserveForm && !isDirty && !saving) {
      if (selectedId) loadEntryFields(loaded, selectedId)
    } else mergeEntryFields(loaded)
    if (placeToRestore) {
      const place = placeToRestore
      placeToRestore = null
      editorPlace.forget()
      restorePlace(place)
    }
  }

  // Without a connection: what the editor had when it was closed
  function showKept() {
    const kept = recall<SceneEditorData>(LAST_READ_KEY)
    if (kept) showData(kept, false)
  }

  async function reloadData({ preserveForm = false }: { preserveForm?: boolean } = {}): Promise<boolean> {
    const currentLoad = ++loadVersion
    const keep = startKeeping()
    if (!data) showKept()
    // Refreshes after a save or an action keep the editor on screen without the loading banner
    if (!data) loading = true
    // A background refresh, such as a new scene on the table, must not hide why the last save failed
    if (!saveError) errorMessage = ''
    try {
      let loaded: SceneEditorData
      let versionBeforeRead: number
      do {
        versionBeforeRead = dataVersion
        loaded = await loadSceneEditorData(supabase)
        // A closed editor must not take the waiting scene from the next one
        if (isDestroyed || currentLoad !== loadVersion) return true
      } while (versionBeforeRead !== dataVersion)
      keep(LAST_READ_KEY, loaded)
      isStale = false
      showData(loaded, preserveForm)
      return true
    } catch (error) {
      if (currentLoad !== loadVersion) return false
      console.error(error)
      if (!data) showKept()
      // What is on the screen stays, and the strip under the header says why it is not fresh
      if (!data || !auth.connectionError) errorMessage = getErrorMessage(error)
      return false
    } finally {
      if (currentLoad === loadVersion) loading = false
    }
  }

  // One press, one attempt. Without a connection there is no button: the data are read again when it is back
  async function retryLoading() {
    if (retrying) return
    retrying = true
    try {
      await reloadData({ preserveForm: isDirty || formOpen })
    } finally {
      retrying = false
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
    sceneLineText = ''
    masterNotes = ''
    locationId = ''
    selectedMapId = ''
    playerIds = null
    stats = { ...DEFAULT_STATS }
  }

  function clearImageUploadState() {
    imageUploadError = ''
  }

  function readEntry(source: SceneEditorData, id: string): FormSnapshot | null {
    if (selectedTab === 'npcs') {
      const npc = source.npcs.find((item) => item.id === id)
      if (!npc) return null
      return {
        title: npc.name,
        alias: npc.alias,
        sceneLineText: '',
        masterNotes: source.npcNotes.get(id) ?? '',
        locationId: '',
        selectedMapId: '',
        playerIds: null,
        stats: { sleep: npc.sleep, hunger: npc.hunger, physical: npc.physical, mental: npc.mental },
      }
    }
    const scene = source.scenes.find((item) => item.id === id)
    if (!scene) return null
    return {
      title: scene.title,
      alias: '',
      locationId: scene.location_id ?? '',
      selectedMapId: scene.selected_map_id ?? '',
      playerIds: scene.player_ids ?? null,
      sceneLineText: scene.scene_line_text,
      masterNotes: source.sceneNotes.get(id) ?? '',
      stats: { ...DEFAULT_STATS },
    }
  }

  function showFields(fields: FormSnapshot) {
    title = fields.title
    alias = fields.alias
    sceneLineText = fields.sceneLineText
    masterNotes = fields.masterNotes
    locationId = fields.locationId
    selectedMapId = fields.selectedMapId
    playerIds = fields.playerIds
    stats = { ...fields.stats }
  }

  function loadEntryFields(source: SceneEditorData, id: string) {
    const entry = readEntry(source, id)
    if (!entry) return
    forgetConflicts()
    showFields(entry)
    savedSnapshot = captureSnapshot()
  }

  function forgetConflicts() {
    conflicts = []
    sentSnapshot = null
  }

  // The form stays with what is typed in it, and takes the rest of the entry from the server
  function mergeEntryFields(source: SceneEditorData) {
    const server = selectedId && savedSnapshot ? readEntry(source, selectedId) : null
    if (!server || !savedSnapshot) return
    // The scene is saved, but its map is still to be opened
    if (savedSnapshot.selectedMapId === MAP_NOT_OPENED) server.selectedMapId = MAP_NOT_OPENED
    const merged = mergeForm(savedSnapshot, captureSnapshot(), server, sentSnapshot)
    showFields(merged.form)
    savedSnapshot = server
    // One that is still not solved stays, though the server has not changed since
    conflicts = FIELD_GROUPS.flat().filter(
      (field) =>
        merged.conflicts.includes(field) || (conflicts.includes(field) && !isGroupEqual([field], merged.form, server)),
    )
  }

  function resetEditingState() {
    notesSaved.hide()
    clearAutosaveTimer()
    clearImageUploadState()
    disarmDelete()
    saveError = false
    heldField = null
    forgetConflicts()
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
  }

  function applyDiscardDraft() {
    clearAutosaveTimer()
    saveError = false
    titleError = false
    errorMessage = ''
    if (selectedId !== null && !draftOpen && data) {
      loadEntryFields(data, selectedId)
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
    // Nothing to ask about what saves itself
    while (action.type !== 'discard-draft' && canSaveBeforeLeaving()) await finishSaving()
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
    else if (action.type === 'create-draft') applyCreateDraft()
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

  // «Назад» from the dossier returns to this NPC
  async function openDossier() {
    const id = currentNpc?.id
    if (!id) return
    // An autosave may be under way: its fields are saved already, but the lists are still being read again
    if ((activeSavePromise || isDirty) && !(await saveChanges())) return
    if (isDestroyed || selectedId !== id) return
    editorPlace.remember({ tab: 'npcs', id, unsaved: null })
    openNpcCharacter(id)
  }

  // The scene waits as it is: a saved one is saved first, a new one is kept with everything typed in it
  async function openLocationInMaterials(request: 'new' | { id: string }) {
    const id = selectedId
    if (imageUploadBusy) {
      imageUploadError = 'Дождись завершения загрузки изображения.'
      return
    }
    // The first save of a new scene may be under way
    if (activeSavePromise && !(await activeSavePromise)) return
    if (id && isDirty && canSave && !(await saveChanges())) return
    if (isDestroyed || (id && selectedId !== id)) return
    const leave = () => {
      if (isDestroyed) return
      const sceneId = selectedId
      editorPlace.remember(
        {
          tab: selectedTab,
          id: sceneId,
          unsaved: sceneId ? (isDirty ? changedFields() : null) : captureSnapshot(),
          errand: {
            sceneTitle: title.trim(),
            wantsLocation: request === 'new',
            isLive: selectedScene?.status === 'active',
            location: null,
          },
        },
        request,
      )
      clearAutosaveTimer()
      router.setBeforeLeaveGuard(null)
      router.navigateTo('materials')
    }
    if (guardLeave(leave, { keepsForm: true })) leave()
  }

  function changedFields(): Partial<FormSnapshot> {
    const current = captureSnapshot()
    const isSame = (key: keyof FormSnapshot) => JSON.stringify(current[key]) === JSON.stringify(savedSnapshot?.[key])
    return Object.fromEntries(Object.entries(current).filter(([key]) => !isSame(key as keyof FormSnapshot)))
  }

  function restorePlace({ id, tab, unsaved, errand }: EditorPlace) {
    if (!data) return
    // Another tab could be pressed while the data was loading
    if (selectedTab !== tab) applySelectTab(tab)
    if (id) {
      if (!allEntries.some((entry) => entry.id === id)) return
      applySelectEntry(id)
    } else if (unsaved) {
      applyCreateDraft()
    }
    if (unsaved) {
      title = unsaved.title ?? title
      sceneLineText = unsaved.sceneLineText ?? sceneLineText
      masterNotes = unsaved.masterNotes ?? masterNotes
      locationId = unsaved.locationId ?? locationId
      selectedMapId = unsaved.selectedMapId ?? selectedMapId
      // null is a choice as well
      if (unsaved.playerIds !== undefined) playerIds = unsaved.playerIds
      // Either could be deleted in «Материалы» meanwhile
      if (!locationTitles.has(locationId)) locationId = ''
      if (!currentLocationMaps.some((map) => map.id === selectedMapId)) selectedMapId = ''
    }
    const created = errand?.location?.id
    if (!created || !locationTitles.has(created)) return
    if (tab === 'history') copyLocationId = created
    // On the table everyone would see the change at once: there the master chooses the location
    else if (selectedScene?.status !== 'active') {
      locationId = created
      handleLocationChange()
    }
  }

  function discardDraft() {
    if (!formOpen) return
    void requestSwitch({ type: 'discard-draft' })
  }

  // ---------- saving ----------
  async function persistSnapshot(snapshot: FormSnapshot): Promise<void> {
    if (selectedTab === 'npcs') {
      const prev = savedSnapshot
      const wasNew = selectedId === null
      const statsChanged = !prev || !isGroupEqual(['stats'], snapshot, prev)
      const notesChanged = wasNew ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (wasNew || statsChanged) {
        // The name of a saved NPC belongs to the dossier: sent from here, it could bring back an old one
        const saved = selectedId
          ? await updateSceneEditorNpc(supabase, selectedId, snapshot.stats)
          : await createSceneEditorNpc(supabase, {
              name: snapshot.title.trim(),
              alias: snapshot.alias.trim(),
              ...snapshot.stats,
            })
        selectedId = saved.id
        draftOpen = false
        upsertNpcInData(saved)
        // No longer edited here: a rename in the dossier must not count as an unsaved change
        title = saved.name
        alias = saved.alias
        savedSnapshot = {
          ...(savedSnapshot ?? snapshot),
          title: saved.name,
          alias: saved.alias,
          stats: { sleep: saved.sleep, hunger: saved.hunger, physical: saved.physical, mental: saved.mental },
          ...(wasNew ? { masterNotes: '' } : {}),
        }
      }

      if (notesChanged && selectedId) {
        await saveSceneEditorNpcNotes(supabase, selectedId, snapshot.masterNotes)
        if (data) {
          const nextNotes = new Map(data.npcNotes)
          nextNotes.set(selectedId, snapshot.masterNotes)
          patchData({ npcNotes: nextNotes })
        }
        savedSnapshot = { ...(savedSnapshot ?? snapshot), masterNotes: snapshot.masterNotes }
        if (masterNotes === snapshot.masterNotes) notesSaved.show()
      }
      return
    }

    if (selectedTab === 'scenes') {
      const prev = savedSnapshot
      const isChanged = (group: FormField[]) => selectedId === null || !prev || !isGroupEqual(group, snapshot, prev)
      const titleChanged = isChanged(['title'])
      const placeChanged = isChanged(['locationId', 'selectedMapId'])
      const lineChanged = isChanged(['sceneLineText'])
      const playersChanged = isChanged(['playerIds'])
      const notesChanged =
        selectedId === null ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (titleChanged || placeChanged || lineChanged || playersChanged) {
        const wasNew = selectedId === null
        const values = {
          title: snapshot.title.trim(),
          location_id: snapshot.locationId,
          selected_map_id: snapshot.selectedMapId || null,
          scene_line_text: snapshot.sceneLineText,
          player_ids: snapshot.playerIds,
        }
        // Only what is changed here: the rest could be changed on another device
        const saved = selectedId
          ? await updateSceneEditorScene(supabase, selectedId, {
              ...(titleChanged && { title: values.title }),
              ...(placeChanged && { location_id: values.location_id, selected_map_id: values.selected_map_id }),
              ...(lineChanged && { scene_line_text: values.scene_line_text }),
              ...(playersChanged && { player_ids: values.player_ids }),
            })
          : await createSceneEditorScene(supabase, values)
        selectedId = saved.id
        draftOpen = false
        upsertSceneInData(saved)
        savedSnapshot = {
          ...(savedSnapshot ?? snapshot),
          ...(titleChanged && { title: saved.title }),
          ...(placeChanged && { locationId: saved.location_id ?? '', selectedMapId: saved.selected_map_id ?? '' }),
          ...(lineChanged && { sceneLineText: saved.scene_line_text }),
          ...(playersChanged && { playerIds: saved.player_ids ?? null }),
          ...(wasNew && { masterNotes: '' }),
        }
        // On the table a new map is chosen to be seen. A scene in preparation leaves it closed.
        const mapId = saved.selected_map_id
        if (placeChanged && saved.status === 'active' && mapId && mapId !== prev?.selectedMapId) {
          // After the eyes pressed before it, and before those pressed later
          const opening = metadataQueue.then(async () => {
            const isClosed = data?.maps.some((map) => map.id === mapId && !map.is_open_to_players)
            if (isClosed) await openMap(mapId, true)
          })
          metadataQueue = opening.catch(() => {})
          try {
            await opening
          } catch (error) {
            // Not saved until players see the map: the retry opens it again
            savedSnapshot = { ...savedSnapshot, selectedMapId: MAP_NOT_OPENED }
            throw error
          }
        }
      }

      if (notesChanged && selectedId) {
        await saveSceneEditorSceneNotes(supabase, selectedId, snapshot.masterNotes)
        if (data) {
          const nextNotes = new Map(data.sceneNotes)
          nextNotes.set(selectedId, snapshot.masterNotes)
          patchData({ sceneNotes: nextNotes })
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

    try {
      do {
        while (isStale) {
          // One request less: the answer is known. The return of the connection saves again
          if (auth.connectionError) throw new AppError('network', 'The connection is lost')
          if (!(await reloadData({ preserveForm: true }))) throw new AppError('network', 'The entry is not read')
        }
        do {
          const snapshot = captureForSave()
          if (savedSnapshot && areSnapshotsEqual(snapshot, savedSnapshot)) continue
          sentSnapshot = snapshot
          await persistSnapshot(snapshot)
        } while (hasFieldsToSave() && canSave)

        await reloadData({ preserveForm: true })
        // Typed while the lists were being read again: its autosave has joined this one
      } while (hasFieldsToSave() && canSave)
      return true
    } catch (error) {
      console.error(error)
      if (error instanceof AppError && error.kind === 'network') isStale = true
      errorMessage = getErrorMessage(error)
      saveError = true
      return false
    } finally {
      saving = false
    }
  }

  // Everything typed, a held field included. A conflict is not solved by leaving the form or starting the scene
  async function saveChanges(): Promise<boolean> {
    heldField = null
    const saved = await saveReadyChanges()
    if (saved && conflicts.length) errorMessage = conflictNote
    return saved && !conflicts.length
  }

  // «Сохранить»: the master has read what differs and chooses what is in the form
  function saveOverConflicts(): Promise<boolean> {
    conflicts = []
    return saveChanges()
  }

  function hasFieldsToSave() {
    return !!savedSnapshot && !areSnapshotsEqual(captureForSave(), savedSnapshot)
  }

  async function saveReadyChanges(): Promise<boolean> {
    clearAutosaveTimer()
    if (!formOpen || readOnly) return true
    if (!canSave) {
      if (!hasTitle) {
        errorMessage =
          selectedTab === 'npcs' ? 'Укажи ФИО или кличку NPC перед сохранением.' : 'Укажи название перед сохранением.'
        titleError = true
      } else if (selectedTab === 'scenes' && !locationId) errorMessage = 'Сначала создай или выбери локацию.'
      else if (selectedTab === 'scenes') errorMessage = 'Выбери хотя бы одного игрока.'
      else if (selectedTab === 'npcs' && !npcStatsValid) {
        errorMessage = 'Показатели NPC должны быть целыми числами от 1 до 10.'
      }
      saveError = true
      return false
    }

    // The running save goes on while there is something left to save
    if (activeSavePromise) return activeSavePromise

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
      return
    }
    if (hasFieldsToSave() && canAutosave()) {
      autosaveTimer = setTimeout(() => {
        void saveReadyChanges()
      }, AUTOSAVE_DELAY_MS)
    }
  }

  function handleSceneTextInput(field: HeldField) {
    if (selectedScene?.status === 'active') heldField = field
    handleFieldInput()
  }

  function handleFieldBlur(event: FocusEvent) {
    const nextTarget = event.relatedTarget as HTMLElement | null
    if (nextTarget?.closest('[data-no-blur-save="true"]')) return
    // Another window is on top, and the field keeps its focus
    if (heldField && document.activeElement === event.target) return
    heldField = null
    if (hasFieldsToSave() && canAutosave()) void saveReadyChanges()
  }

  // A new scene or NPC is made only by the button
  function canAutosave() {
    return canSave && !isNewDraft
  }

  // A save that has failed is asked about instead
  function canSaveBeforeLeaving() {
    return !!activeSavePromise || (isDirty && canAutosave() && !saveError && !conflicts.length)
  }

  // Waits for the running save itself: saveChanges answers at once when the form cannot be saved any more
  async function finishSaving() {
    heldField = null
    await (activeSavePromise ?? saveChanges())
  }

  function handleLocationChange() {
    selectedMapId = getFirstMapId(data, locationId)
    handleDiscreteChange()
  }

  function selectSceneMap(mapId: string) {
    if (selectedMapId === mapId) return
    selectedMapId = mapId
    handleDiscreteChange()
  }

  function choosePlayers(chosen: string[]) {
    playerIds = toPlayerList(chosen, playerIds)
    handleDiscreteChange()
  }

  function handleDiscreteChange() {
    clearAutosaveTimer()
    saveError = false
    errorMessage = ''
    if (canAutosave() && hasFieldsToSave()) void saveReadyChanges()
  }

  // ---------- leave dialog ----------
  async function confirmSaveAndProceed() {
    if (!pendingAction || confirmSaving || imageUploadBusy) return
    const action = pendingAction
    confirmSaving = true
    try {
      const saved = await saveOverConflicts()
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
    const scene = selectedScene
    await askThenPlay(scene.id, async () => {
      await startSceneEditorScene(supabase, scene.id)
      upsertSceneInData({ ...scene, status: 'active' })
    })
  }

  // The window about what players do not see yet is open. It covers the editor, so the scene cannot change under it.
  let startQuestion = $state.raw<(SceneStartQuestion & { play: () => Promise<void> }) | null>(null)

  async function askThenPlay(sceneId: string, play: () => Promise<void>) {
    saving = true
    errorMessage = ''
    let question: SceneStartQuestion | null
    try {
      question = await askBeforeSceneStart(sceneId)
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      return
    } finally {
      saving = false
    }
    if (question) startQuestion = { ...question, play }
    else await playScene(play)
  }

  async function playScene(play: () => Promise<void>): Promise<boolean> {
    saving = true
    errorMessage = ''
    try {
      await play()
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      return false
    } finally {
      saving = false
    }
    await reloadData({ preserveForm: true })
    return true
  }

  function reportHiddenMap(error: unknown) {
    console.error(error)
    errorMessage = MAP_LEFT_HIDDEN
  }

  async function restoreSelectedScene() {
    if (!selectedScene || selectedScene.status !== 'completed' || saving || imageUploadBusy) return
    const scene = selectedScene
    await askThenPlay(scene.id, async () => {
      await restoreSceneEditorScene(supabase, scene.id)
      upsertSceneInData({ ...scene, status: 'active', completed_at: null })
      applySelectTab('scenes')
      applySelectEntry(scene.id)
    })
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
        patchData({ scenes: data.scenes.filter((scene) => scene.id !== deletedId) })
      } else {
        const portraitPath = data.npcs.find((npc) => npc.id === deletedId)?.portrait_path
        await deleteSceneEditorNpc(supabase, deletedId)
        patchData({ npcs: data.npcs.filter((npc) => npc.id !== deletedId) })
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
        sceneId={selectedId}
        bind:title
        bind:locationId
        {selectedMapId}
        {playerIds}
        outsiders={outsidersOf(playerIds, locationReaders)}
        onChoosePlayers={choosePlayers}
        bind:sceneLineText
        bind:masterNotes
        notesSaved={notesSaved.visible}
        locations={locationOptions}
        locationTitle={locationTitles.get(locationId) ?? ''}
        maps={mapItems}
        photos={photoItems}
        locationPhotos={locationPhotoItems}
        npcs={npcOptions}
        isActive={selectedScene?.status === 'active'}
        {titleError}
        imageBusy={imageUploadBusy}
        imageError={imageUploadError}
        {npcBusy}
        onFieldInput={handleFieldInput}
        onSceneTextInput={handleSceneTextInput}
        onFieldBlur={handleFieldBlur}
        onLocationChange={handleLocationChange}
        onSelectMap={selectSceneMap}
        onOpenLocation={() => void openLocationInMaterials({ id: locationId })}
        onCreateLocation={() => void openLocationInMaterials('new')}
        onShowLocations={loadLocationCovers}
        onPhotoFiles={uploadImages}
        onUploadRejected={(message) => (imageUploadError = message)}
        onSavePhotoCaption={(photoId, caption) => updateSceneEditorPhotoMetadata(photoId, { caption })}
        onTogglePhoto={(photoId, hidden) => updateSceneEditorPhotoMetadata(photoId, { hidden })}
        onToggleMap={(mapId, isOpen) => void toggleMap(mapId, isOpen)}
        onToggleLocationPhoto={(photoId, isOpen) => void toggleLocationPhoto(photoId, isOpen)}
        onDeletePhoto={removeSceneEditorPhoto}
        onMovePhoto={(photoId) => void movePhotoToLocation(photoId)}
        onToggleNpc={toggleSceneNpc}
      />
    {:else if formOpen && selectedTab === 'npcs'}
      <SceneEditorNpcForm
        bind:title
        bind:alias
        bind:masterNotes
        notesSaved={notesSaved.visible}
        bind:stats
        npc={currentNpc}
        portraitUrl={portraitPreviewUrl}
        isCreating={isNewDraft && saving}
        usageLine={currentNpc && !currentNpc.revealed ? `${usageLine} · скрыт от игроков` : usageLine}
        {titleError}
        onFieldInput={handleFieldInput}
        onFieldBlur={handleFieldBlur}
        onStatChange={handleDiscreteChange}
        onOpenDossier={() => void openDossier()}
      />
    {:else if formOpen && selectedTab === 'history' && selectedScene}
      <SceneEditorHistoryView
        {title}
        completedAt={formatLongDate(selectedScene.completed_at)}
        players={describeScenePlayers(selectedScene.player_ids)}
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
    {saveState}
    {saveBlockedReason}
    busy={saving || imageUploadBusy}
    showDelete={!!selectedId}
    {deleteBlockedReason}
    {deleteArmed}
    action={summaryAction}
    copy={summaryCopy}
    bind:copyLocationId
    locations={locationOptions}
    showTableLink={selectedTab === 'scenes' && selectedScene?.status === 'active'}
    showViewAs={selectedTab === 'scenes' && !!selectedScene && !isNewDraft}
    showDiscardDraft={isNewDraft}
    showDiscardChanges={!isNewDraft && isDirty && !saving && (saveError || !canSave || conflicts.length > 0)}
    onSave={saveOverConflicts}
    onDelete={requestDelete}
    onStart={startSelectedScene}
    onViewAs={(id) => openViewAs(id, selectedScene?.status === 'ready' ? selectedScene.id : null)}
    onRestore={restoreSelectedScene}
    onCopy={copySelectedScene}
    onCreateLocation={() => void openLocationInMaterials('new')}
    onDiscard={discardDraft}
  />

  {#if loading || errorMessage}
    <div class="scene-editor-feedback" data-testid="scene-editor-feedback" role={errorMessage ? 'alert' : 'status'}>
      <span>{errorMessage || 'Загружаем данные…'}</span>
      {#if errorMessage && auth.connectionError}
        <ConnectionWait />
      {:else if errorMessage}
        <SecondaryButton
          data-testid="scene-editor-retry-button"
          disabled={retrying}
          onclick={() => void retryLoading()}
        >
          {retrying ? 'Загружаем…' : 'Повторить'}
        </SecondaryButton>
      {/if}
    </div>
  {/if}

  {#if startQuestion}
    {@const { parts, play } = startQuestion}
    <SceneStartDialog
      {parts}
      onstart={() => playScene(play)}
      openMap={(mapId) => openMap(mapId, true)}
      onmapfailed={reportHiddenMap}
      onclose={() => (startQuestion = null)}
    />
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
    <LeaveDialog
      text={imageUploadBusy
        ? 'Дождись, пока загрузится изображение.'
        : saveError
          ? 'Последнее сохранение не прошло. Сохранить ещё раз или отменить правки?'
          : saving
            ? 'Изменения ещё сохраняются. Дождаться сохранения и перейти?'
            : pendingAction.type === 'leave'
              ? 'Сохранить правки, прежде чем уйти из редактора?'
              : 'Сохранить правки, прежде чем переключиться?'}
      changes={pendingChanges}
      error={saveError}
      saving={confirmSaving}
      saveDisabled={imageUploadBusy}
      discardDisabled={saving || imageUploadBusy}
      onsave={confirmSaveAndProceed}
      ondiscard={confirmDiscardAndProceed}
      onstay={cancelPendingAction}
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
  }

  .scene-editor-confirm-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }
</style>

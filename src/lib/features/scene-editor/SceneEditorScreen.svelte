<script lang="ts">
  import { onMount } from 'svelte'
  import './scene-editor.css'
  import SceneEditorNavigator from './SceneEditorNavigator.svelte'
  import SceneEditorWorkspace from './SceneEditorWorkspace.svelte'
  import SceneEditorSummary from './SceneEditorSummary.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import { router } from '../../router/router.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import {
    createSceneEditorLocation,
    createSceneEditorMap,
    createSceneEditorNpc,
    createSceneEditorPhoto,
    createSceneEditorScene,
    deleteSceneEditorMap,
    deleteSceneEditorPhoto,
    deleteSceneEditorScene,
    downloadSceneEditorAsset,
    loadSceneEditorData,
    removeSceneEditorAsset,
    restoreSceneEditorScene,
    saveSceneEditorNpcNotes,
    saveSceneEditorSceneNotes,
    startSceneEditorScene,
    updateSceneEditorLocation,
    updateSceneEditorMap,
    updateSceneEditorNpc,
    updateSceneEditorPhoto,
    updateSceneEditorScene,
    uploadSceneEditorAsset,
    type SceneEditorData,
    type SceneEditorAssetBucket,
    type SceneEditorLocation,
    type SceneEditorMap,
    type SceneEditorNpc,
    type SceneEditorPhoto,
    type SceneEditorScene,
  } from '../../repositories/scene-editor.ts'
  import { AppError } from '../../supabase/errors.ts'
  import { areNpcStatsValid, type NpcStats } from './validation.ts'
  import { ImageProcessingError, prepareImage } from './image-processing.ts'

  type EditorTab = 'scenes' | 'locations' | 'npcs' | 'history'
  interface Tab {
    id: EditorTab
    label: string
    createLabel?: string
  }
  interface Entry {
    id: string
    title: string
    status?: string
  }
  interface FormSnapshot {
    title: string
    occupation: string
    sceneLineText: string
    masterNotes: string
    locationId: string
    selectedMapId: string
    stats: NpcStats
  }
  type PendingAction =
    | { type: 'tab'; tab: EditorTab }
    | { type: 'entry'; id: string }
    | { type: 'create-draft' }
    | { type: 'discard-draft' }
    | { type: 'leave'; proceed: () => void }

  const AUTOSAVE_DELAY_MS = 500
  const DEFAULT_STATS: NpcStats = { sleep: 10, hunger: 10, physical: 10, mental: 10 }
  const MAP_IMAGE_LIMIT = { maxBytes: 71_680, maxDimension: 1700 }
  const PHOTO_IMAGE_LIMIT = { maxBytes: 51_200, maxDimension: 1920 }

  const tabs: Tab[] = [
    { id: 'scenes', label: 'Сцены', createLabel: 'Новая сцена' },
    { id: 'locations', label: 'Локации', createLabel: 'Новая локация' },
    { id: 'npcs', label: 'NPC', createLabel: 'Новый NPC' },
    { id: 'history', label: 'История' },
  ]

  let data = $state<SceneEditorData | null>(null)
  let selectedTab = $state<EditorTab>('scenes')
  let selectedId = $state<string | null>(null)
  let draftOpen = $state(false)
  let searchQuery = $state('')
  let title = $state('')
  let occupation = $state('')
  let sceneLineText = $state('')
  let masterNotes = $state('')
  let locationId = $state('')
  let selectedMapId = $state('')
  let stats = $state<NpcStats>({ ...DEFAULT_STATS })
  let savedSnapshot = $state<FormSnapshot | null>(null)
  let loading = $state(true)
  let saving = $state(false)
  let saveError = $state(false)
  let saveStatus = $state('Загрузка данных…')
  let errorMessage = $state('')
  let pendingAction = $state<PendingAction | null>(null)
  let confirmSaving = $state(false)
  let selectedImageFile = $state<File | null>(null)
  let imageUploadBusy = $state(false)
  let imageUploadError = $state('')
  // Caption, visibility and map label saves run one after another without locking the editor
  let metadataQueue: Promise<void> = Promise.resolve()
  let metadataSavesPending = $state(0)
  let mapLabel = $state('')
  let photoCaption = $state('')
  let assetPreviewUrls = $state<Record<string, string>>({})
  const assetPreviewRequests = new Map<string, Promise<void>>()
  let isDestroyed = false

  let autosaveTimer: ReturnType<typeof setTimeout> | undefined
  let activeSavePromise: Promise<boolean> | null = null
  let saveQueued = false
  let loadVersion = 0

  const activeTab = $derived(tabs.find((tab) => tab.id === selectedTab) ?? tabs[0])
  const formOpen = $derived(draftOpen || selectedId !== null)
  const isNewDraft = $derived(draftOpen && selectedId === null)
  const selectedScene = $derived<SceneEditorScene | null>(data?.scenes.find((scene) => scene.id === selectedId) ?? null)
  const readOnly = $derived(selectedTab === 'history' || selectedScene?.status === 'completed')
  const entityStatus = $derived(
    selectedTab === 'scenes' || selectedTab === 'history' ? (selectedScene?.status ?? null) : null,
  )
  const npcStatsValid = $derived(selectedTab !== 'npcs' || areNpcStatsValid(stats))
  const isDirty = $derived.by(() => {
    if (!formOpen || readOnly || !savedSnapshot) return false
    return !areSnapshotsEqual(captureSnapshot(), savedSnapshot)
  })
  const hasUnsavedWork = $derived(isDirty || saving || saveError || imageUploadBusy)
  const canSave = $derived(
    formOpen && !readOnly && !!title.trim() && (selectedTab !== 'scenes' || !!locationId) && npcStatsValid,
  )
  const entries = $derived.by(() => {
    if (!data) return []
    const query = searchQuery.trim().toLocaleLowerCase()
    let rows: Entry[] = []
    if (selectedTab === 'locations')
      rows = data.locations.map((location) => ({ id: location.id, title: location.title }))
    else if (selectedTab === 'npcs') rows = data.npcs.map((npc) => ({ id: npc.id, title: npc.name }))
    else {
      rows = data.scenes
        .filter((scene) => (selectedTab === 'history' ? scene.status === 'completed' : scene.status !== 'completed'))
        .map((scene) => ({ id: scene.id, title: scene.title, status: scene.status }))
    }
    return rows.filter((entry) => entry.title.toLocaleLowerCase().includes(query))
  })
  const mapOptions = $derived(
    (data?.maps ?? []).filter((map) => map.location_id === locationId).map((map) => ({ id: map.id, title: map.label })),
  )
  const locationOptions = $derived(
    (data?.locations ?? []).map((location) => ({ id: location.id, title: location.title })),
  )
  const currentLocationMaps = $derived(
    (data?.maps ?? []).filter((map) => map.location_id === (selectedTab === 'locations' ? selectedId : locationId)),
  )
  const currentScenePhotos = $derived((data?.photos ?? []).filter((photo) => photo.scene_id === selectedId))
  const currentNpc = $derived(data?.npcs.find((npc) => npc.id === selectedId) ?? null)
  const mapItems = $derived(
    currentLocationMaps.map((map) => {
      const locationIsActive = data?.scenes.some(
        (scene) => scene.location_id === map.location_id && scene.status === 'active',
      )
      const mapIsInHistory = data?.scenes.some(
        (scene) => scene.selected_map_id === map.id && scene.status === 'completed',
      )
      const mapIsReferenced = data?.scenes.some((scene) => scene.selected_map_id === map.id)
      return {
        id: map.id,
        label: map.label,
        storagePath: map.storage_path,
        previewUrl: assetPreviewUrls[`location-maps:${map.storage_path}`] ?? null,
        canEdit: !locationIsActive && !mapIsInHistory,
        canDelete: !locationIsActive && !mapIsReferenced,
      }
    }),
  )
  const photoItems = $derived(
    currentScenePhotos.map((photo) => ({
      id: photo.id,
      caption: photo.caption,
      storagePath: photo.storage_path,
      previewUrl: assetPreviewUrls[`scene-photos:${photo.storage_path}`] ?? null,
      hidden: photo.hidden,
      canDelete: selectedScene?.status === 'ready',
    })),
  )
  const canEditPortrait = $derived(
    !!currentNpc &&
      !(
        data?.sceneNpcs.some(
          (relation) =>
            relation.npc_id === currentNpc.id &&
            data?.scenes.some((scene) => scene.id === relation.scene_id && scene.status === 'completed'),
        ) ?? false
      ),
  )
  const portraitPreviewUrl = $derived(
    currentNpc?.portrait_path ? (assetPreviewUrls[`portraits:${currentNpc.portrait_path}`] ?? null) : null,
  )
  const portraitExists = $derived(!!currentNpc?.portrait_path)
  const summaryHeadingFallback = $derived(
    selectedTab === 'locations' ? 'Локация' : selectedTab === 'npcs' ? 'NPC' : 'Сцена',
  )
  const summaryLabel = $derived(
    selectedTab === 'locations' ? 'СВЯЗИ' : selectedTab === 'npcs' ? 'РОД ЗАНЯТИЙ' : 'ЛОКАЦИЯ',
  )
  const summaryValue = $derived.by(() => {
    if (selectedTab === 'locations') return selectedId ? title.trim() || '—' : formOpen ? 'Новая локация' : '—'
    if (selectedTab === 'npcs') return formOpen ? occupation.trim() || '—' : '—'
    return data?.locations.find((location) => location.id === locationId)?.title ?? '—'
  })
  const summaryCounts = $derived.by(() => {
    if (selectedTab === 'locations') {
      const mapCount = selectedId ? (data?.maps.filter((map) => map.location_id === selectedId).length ?? 0) : 0
      const sceneCount = selectedId ? (data?.scenes.filter((scene) => scene.location_id === selectedId).length ?? 0) : 0
      return [
        { value: mapCount, label: 'карт' },
        { value: sceneCount, label: 'сцен' },
      ]
    }
    if (selectedTab === 'npcs') {
      const sceneCount = selectedId
        ? (data?.sceneNpcs.filter((relation) => relation.npc_id === selectedId).length ?? 0)
        : 0
      return [{ value: sceneCount, label: 'сцен' }]
    }
    const mapCount = data?.maps.filter((map) => map.location_id === locationId).length ?? 0
    const photoCount = selectedId ? (data?.photos.filter((photo) => photo.scene_id === selectedId).length ?? 0) : 0
    const npcCount = selectedId
      ? (data?.sceneNpcs.filter((relation) => relation.scene_id === selectedId).length ?? 0)
      : 0
    return [
      { value: mapCount, label: 'карты' },
      { value: photoCount, label: 'фото' },
      { value: npcCount, label: 'NPC' },
    ]
  })

  $effect(() => {
    if (!data) return

    const assets: { bucket: SceneEditorAssetBucket; path: string }[] = []
    if (selectedTab === 'locations' || selectedTab === 'scenes') {
      currentLocationMaps.forEach((map) => assets.push({ bucket: 'location-maps', path: map.storage_path }))
    }
    if (selectedTab === 'scenes') {
      currentScenePhotos.forEach((photo) => assets.push({ bucket: 'scene-photos', path: photo.storage_path }))
    }
    if (selectedTab === 'npcs' && currentNpc?.portrait_path) {
      assets.push({ bucket: 'portraits', path: currentNpc.portrait_path })
    }
    assets.forEach(({ bucket, path }) => void ensureAssetPreview(bucket, path))
  })

  onMount(() => {
    void reloadData()
    router.setBeforeLeaveGuard((proceed) => {
      if (!hasUnsavedWork) {
        if (!metadataSavesPending) return true
        void metadataQueue.then(proceed)
        return false
      }
      clearAutosaveTimer()
      pendingAction = { type: 'leave', proceed }
      return false
    })
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedWork && !metadataSavesPending) return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      isDestroyed = true
      clearAutosaveTimer()
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      Object.values(assetPreviewUrls).forEach((previewUrl) => URL.revokeObjectURL(previewUrl))
    }
  })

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
    if (bucket === 'location-maps') return data.maps.some((map) => map.storage_path === path)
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

  function clearAutosaveTimer() {
    clearTimeout(autosaveTimer)
    autosaveTimer = undefined
  }

  function captureSnapshot(): FormSnapshot {
    return {
      title,
      occupation,
      sceneLineText,
      masterNotes,
      locationId,
      selectedMapId,
      stats: { ...stats },
    }
  }

  function areSnapshotsEqual(a: FormSnapshot, b: FormSnapshot): boolean {
    return (
      a.title.trim() === b.title.trim() &&
      a.occupation.trim() === b.occupation.trim() &&
      a.sceneLineText === b.sceneLineText &&
      a.masterNotes === b.masterNotes &&
      a.locationId === b.locationId &&
      a.selectedMapId === b.selectedMapId &&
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

  function upsertLocationInData(location: SceneEditorLocation) {
    if (!data) return
    const next = data.locations.some((item) => item.id === location.id)
      ? data.locations.map((item) => (item.id === location.id ? location : item))
      : [...data.locations, location]
    next.sort((a, b) => a.title.localeCompare(b.title))
    data = { ...data, locations: next }
  }

  function upsertMapInData(map: SceneEditorMap) {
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
    next.sort((a, b) => a.name.localeCompare(b.name))
    data = { ...data, npcs: next }
  }

  function upsertSceneInData(scene: SceneEditorScene) {
    if (!data) return
    const rest = data.scenes.filter((item) => item.id !== scene.id)
    data = { ...data, scenes: [scene, ...rest] }
  }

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

  async function uploadSelectedImage(file: File) {
    if (imageUploadBusy || !selectedId) return
    if (selectedTab === 'locations' && !mapLabel.trim()) {
      imageUploadError = 'Сначала укажи подпись карты.'
      return
    }

    const bucket: SceneEditorAssetBucket =
      selectedTab === 'locations' ? 'location-maps' : selectedTab === 'npcs' ? 'portraits' : 'scene-photos'
    const limits = bucket === 'location-maps' ? MAP_IMAGE_LIMIT : PHOTO_IMAGE_LIMIT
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
          const nextOrder = Math.max(-1, ...currentLocationMaps.map((map) => map.sort_order)) + 1
          const map = await createSceneEditorMap(supabase, {
            id: mapId,
            location_id: selectedId,
            label: mapLabel.trim(),
            storage_path: path,
            sort_order: nextOrder,
          })
          upsertMapInData(map)
          setAssetPreview(bucket, path, preparedFile)
          mapLabel = ''
          saveStatus = 'Карта загружена'
        } catch (error) {
          if (!(await cleanupUploadedAsset(bucket, path))) uploadWarning = ORPHANED_UPLOAD_WARNING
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
          saveStatus = 'Портрет обновлён'
        } catch (error) {
          if (!(await cleanupUploadedAsset(bucket, path))) uploadWarning = ORPHANED_UPLOAD_WARNING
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
          const nextOrder = Math.max(-1, ...currentScenePhotos.map((photo) => photo.sort_order)) + 1
          const photo = await createSceneEditorPhoto(supabase, {
            id: photoId,
            scene_id: scene.id,
            storage_path: path,
            caption: photoCaption.trim(),
            hidden: false,
            sort_order: nextOrder,
          })
          upsertPhotoInData(photo)
          setAssetPreview(bucket, path, preparedFile)
          photoCaption = ''
          saveStatus = 'Фотография загружена'
        } catch (error) {
          if (!(await cleanupUploadedAsset(bucket, path))) uploadWarning = ORPHANED_UPLOAD_WARNING
          throw error
        }
      }

      selectedImageFile = null
      imageUploadError = uploadWarning
    } catch (error) {
      console.error(error)
      const message = error instanceof ImageProcessingError ? error.message : getErrorMessage(error)
      imageUploadError = uploadWarning ? `${message} ${uploadWarning}` : message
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
      await deleteSceneEditorMap(supabase, map.id)
      mapRowDeleted = true
      if (data) data = { ...data, maps: data.maps.filter((item) => item.id !== map.id) }
      revokeAssetPreview('location-maps', map.storage_path)
      await removeSceneEditorAsset(supabase, 'location-maps', map.storage_path)
      saveStatus = 'Карта удалена'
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
      saveStatus = 'Фотография удалена'
    } catch (error) {
      console.error(error)
      imageUploadError = photoRowDeleted
        ? 'Фотография удалена, но её файл не удалось удалить из хранилища.'
        : getErrorMessage(error)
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
      saveStatus = 'Портрет удалён'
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

  function queueMetadataSave(save: () => Promise<void>): Promise<void> {
    metadataSavesPending += 1
    metadataQueue = metadataQueue.then(async () => {
      try {
        await save()
      } catch (error) {
        console.error(error)
        imageUploadError = getErrorMessage(error)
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
      upsertMapInData(await updateSceneEditorMap(supabase, map.id, { label: nextLabel }))
    })
  }

  function updateSceneEditorPhotoMetadata(photoId: string, changes: { caption?: string; hidden?: boolean }) {
    return queueMetadataSave(async () => {
      const photo = data?.photos.find((item) => item.id === photoId)
      if (!photo) return
      const unchanged =
        (changes.caption ?? photo.caption) === photo.caption && (changes.hidden ?? photo.hidden) === photo.hidden
      if (unchanged) return
      upsertPhotoInData(await updateSceneEditorPhoto(supabase, photoId, changes))
    })
  }

  async function reloadData({ preserveForm = false }: { preserveForm?: boolean } = {}): Promise<boolean> {
    const currentLoad = ++loadVersion
    // Refreshes after a save or an action keep the editor on screen without the loading banner
    if (!data) loading = true
    errorMessage = ''
    try {
      const loaded = await loadSceneEditorData(supabase)
      if (currentLoad !== loadVersion) return true
      data = loaded
      if (!preserveForm && !isDirty && !saving) {
        if (selectedId) loadEntryFields(loaded, selectedId)
        saveStatus = selectedId ? 'Все изменения сохранены' : 'Нет выбранной записи'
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

  function clearFields() {
    title = ''
    occupation = ''
    sceneLineText = ''
    masterNotes = ''
    locationId = selectedTab === 'scenes' ? (data?.locations[0]?.id ?? '') : ''
    selectedMapId = ''
    stats = { ...DEFAULT_STATS }
  }

  function clearImageUploadState() {
    selectedImageFile = null
    imageUploadError = ''
    mapLabel = ''
    photoCaption = ''
  }

  function loadEntryFields(source: SceneEditorData, id: string) {
    if (selectedTab === 'locations') {
      const location = source.locations.find((item) => item.id === id)
      if (!location) return
      title = location.title
      occupation = ''
      sceneLineText = ''
      masterNotes = ''
      locationId = location.id
      selectedMapId = ''
      stats = { ...DEFAULT_STATS }
    } else if (selectedTab === 'npcs') {
      const npc = source.npcs.find((item) => item.id === id)
      if (!npc) return
      title = npc.name
      occupation = npc.occupation
      sceneLineText = ''
      masterNotes = source.npcNotes.get(id) ?? ''
      locationId = ''
      selectedMapId = ''
      stats = { sleep: npc.sleep, hunger: npc.hunger, physical: npc.physical, mental: npc.mental }
    } else {
      const scene = source.scenes.find((item) => item.id === id)
      if (!scene) return
      title = scene.title
      occupation = ''
      locationId = scene.location_id
      selectedMapId = scene.selected_map_id ?? ''
      sceneLineText = scene.scene_line_text
      masterNotes = source.sceneNotes.get(id) ?? ''
      stats = { ...DEFAULT_STATS }
    }
    savedSnapshot = captureSnapshot()
  }

  function applySelectTab(tab: EditorTab) {
    clearAutosaveTimer()
    clearImageUploadState()
    selectedTab = tab
    selectedId = null
    draftOpen = false
    searchQuery = ''
    saveError = false
    errorMessage = ''
    clearFields()
    savedSnapshot = null
    saveStatus = 'Нет выбранной записи'
  }

  function applyCreateDraft() {
    if (!activeTab.createLabel) return
    clearAutosaveTimer()
    clearImageUploadState()
    selectedId = null
    draftOpen = true
    saveError = false
    errorMessage = ''
    clearFields()
    savedSnapshot = captureSnapshot()
    saveStatus = 'Черновик не сохранён'
  }

  function applySelectEntry(id: string) {
    if (!data) return
    clearAutosaveTimer()
    clearImageUploadState()
    draftOpen = false
    selectedId = id
    saveError = false
    errorMessage = ''
    loadEntryFields(data, id)
    saveStatus = 'Все изменения сохранены'
  }

  function applyDiscardDraft() {
    clearAutosaveTimer()
    saveError = false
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
    saveStatus = 'Черновик отменён'
  }

  async function requestSwitch(action: PendingAction) {
    // A caption saved on blur goes first, so the switch does not ask about it
    await metadataQueue
    if (imageUploadBusy) {
      imageUploadError = 'Дождись завершения загрузки изображения.'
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
    else if (action.type === 'create-draft') applyCreateDraft()
    else if (action.type === 'discard-draft') applyDiscardDraft()
    else if (action.type === 'leave') action.proceed()
  }

  function selectTab(tab: EditorTab) {
    if (tab === selectedTab && !formOpen) return
    void requestSwitch({ type: 'tab', tab })
  }

  function createDraft() {
    if (!activeTab.createLabel) return
    if (isNewDraft && !hasUnsavedWork) return
    void requestSwitch({ type: 'create-draft' })
  }

  function selectEntry(id: string) {
    if (!data) return
    if (id === selectedId && !draftOpen) return
    void requestSwitch({ type: 'entry', id })
  }

  function discardDraft() {
    if (!formOpen) return
    void requestSwitch({ type: 'discard-draft' })
  }

  async function persistSnapshot(snapshot: FormSnapshot): Promise<void> {
    if (selectedTab === 'locations') {
      const saved = selectedId
        ? await updateSceneEditorLocation(supabase, selectedId, { title: snapshot.title.trim() })
        : await createSceneEditorLocation(supabase, snapshot.title.trim())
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
        snapshot.occupation.trim() !== prev.occupation.trim() ||
        snapshot.stats.sleep !== prev.stats.sleep ||
        snapshot.stats.hunger !== prev.stats.hunger ||
        snapshot.stats.physical !== prev.stats.physical ||
        snapshot.stats.mental !== prev.stats.mental
      const notesChanged =
        selectedId === null ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (entityChanged) {
        const wasNew = selectedId === null
        const values = {
          name: snapshot.title.trim(),
          occupation: snapshot.occupation.trim(),
          ...snapshot.stats,
        }
        const saved = selectedId
          ? await updateSceneEditorNpc(supabase, selectedId, values)
          : await createSceneEditorNpc(supabase, values)
        selectedId = saved.id
        draftOpen = false
        upsertNpcInData(saved)
        savedSnapshot = {
          ...(savedSnapshot ?? snapshot),
          title: saved.name,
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
        snapshot.sceneLineText !== prev.sceneLineText
      const notesChanged =
        selectedId === null ? snapshot.masterNotes !== '' : snapshot.masterNotes !== prev?.masterNotes

      if (entityChanged) {
        const wasNew = selectedId === null
        const values = {
          title: snapshot.title.trim(),
          location_id: snapshot.locationId,
          selected_map_id: snapshot.selectedMapId || null,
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
          locationId: saved.location_id,
          selectedMapId: saved.selected_map_id ?? '',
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
      if (refreshed && !isDirty && !saveError) saveStatus = 'Все изменения сохранены'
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
      if (!title.trim()) errorMessage = 'Укажи название перед сохранением.'
      else if (selectedTab === 'scenes' && !locationId) errorMessage = 'Сначала создай или выбери локацию.'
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
    saveError = false
    errorMessage = ''
    if (!isDirty) {
      if (!saving) saveStatus = selectedId ? 'Все изменения сохранены' : 'Черновик не сохранён'
      return
    }
    if (selectedTab === 'npcs' && !npcStatsValid) {
      if (!saving) saveStatus = 'Проверь показатели NPC (1–10)'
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
    selectedMapId = ''
    handleDiscreteChange()
  }

  function handleDiscreteChange() {
    clearAutosaveTimer()
    saveError = false
    errorMessage = ''
    if (selectedId && canSave && isDirty) void saveChanges()
    else if (isDirty) saveStatus = 'Есть несохранённые изменения'
  }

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

  async function deleteSelectedScene() {
    if (!selectedScene || saving || imageUploadBusy) return
    if (!window.confirm(`Удалить сцену «${selectedScene.title}»? Это действие нельзя отменить.`)) return
    saving = true
    errorMessage = ''
    try {
      const deletedId = selectedScene.id
      await deleteSceneEditorScene(supabase, deletedId)
      if (data) data = { ...data, scenes: data.scenes.filter((scene) => scene.id !== deletedId) }
      selectedId = null
      draftOpen = false
      savedSnapshot = null
      clearFields()
      const refreshed = await reloadData({ preserveForm: false })
      if (refreshed) saveStatus = 'Сцена удалена'
    } catch (error) {
      console.error(error)
      errorMessage = getErrorMessage(error)
      saveStatus = 'Не удалось удалить сцену'
    } finally {
      saving = false
    }
  }
</script>

<section class="scene-editor-screen" data-testid="scene-editor-screen" aria-label="Редактор сцен">
  <SceneEditorNavigator
    {tabs}
    bind:selectedTab
    {activeTab}
    {draftOpen}
    bind:searchQuery
    bind:title
    {entries}
    {selectedId}
    onSelectTab={selectTab}
    onSelectEntry={selectEntry}
    onCreateDraft={createDraft}
  />
  <SceneEditorWorkspace
    {selectedTab}
    {activeTab}
    draftOpen={formOpen}
    bind:title
    bind:occupation
    bind:sceneLineText
    bind:masterNotes
    locations={locationOptions}
    maps={mapOptions}
    {mapItems}
    {photoItems}
    bind:locationId
    bind:selectedMapId
    bind:stats
    isPersisted={selectedId !== null}
    bind:imageFile={selectedImageFile}
    imageBusy={imageUploadBusy}
    imageError={imageUploadError}
    bind:mapLabel
    bind:photoCaption
    {portraitPreviewUrl}
    {portraitExists}
    {canEditPortrait}
    {readOnly}
    onCreateDraft={createDraft}
    onFieldInput={handleFieldInput}
    onFieldBlur={handleFieldBlur}
    onLocationChange={handleLocationChange}
    onDiscreteChange={handleDiscreteChange}
    onImageSelect={uploadSelectedImage}
    onDeleteMap={removeSceneEditorMap}
    onSaveMapLabel={saveMapLabel}
    onDeletePhoto={removeSceneEditorPhoto}
    onSavePhotoCaption={(photoId, caption) => updateSceneEditorPhotoMetadata(photoId, { caption })}
    onTogglePhoto={(photoId, hidden) => updateSceneEditorPhotoMetadata(photoId, { hidden })}
    onRemovePortrait={removeNpcPortrait}
  />
  <SceneEditorSummary
    draftOpen={formOpen}
    {isNewDraft}
    isDirty={isDirty || saveError}
    {saveStatus}
    {entityStatus}
    {title}
    fallbackTitle={summaryHeadingFallback}
    {summaryLabel}
    {summaryValue}
    {summaryCounts}
    {readOnly}
    saving={saving || imageUploadBusy}
    {canSave}
    onSave={saveChanges}
    onStart={startSelectedScene}
    onRestore={restoreSelectedScene}
    onDelete={deleteSelectedScene}
    onDiscardDraft={discardDraft}
  />
  {#if loading || errorMessage}
    <div class="scene-editor-feedback" data-testid="scene-editor-feedback" role={errorMessage ? 'alert' : 'status'}>
      {errorMessage || 'Загружаем данные из Supabase…'}
      {#if errorMessage}
        <button
          data-testid="scene-editor-retry-button"
          type="button"
          onclick={() => reloadData({ preserveForm: isDirty || formOpen })}
        >
          Повторить
        </button>
      {/if}
    </div>
  {/if}

  {#if pendingAction}
    <div
      class="scene-editor-confirm-overlay"
      data-testid="scene-editor-confirm-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scene-editor-confirm-title"
    >
      <DialogPanel err={saveError}>
        <h2 id="scene-editor-confirm-title" class="dialog-title">Несохранённые изменения</h2>
        <p class="dialog-text">
          {#if imageUploadBusy}
            Дождись завершения загрузки изображения перед переходом.
          {:else if saveError}
            Последнее сохранение завершилось ошибкой. Сохранить изменения или отменить их?
          {:else if saving}
            Изменения ещё сохраняются. Дождаться сохранения и перейти?
          {:else}
            В редакторе есть несохранённые изменения. Сохранить их перед переходом?
          {/if}
        </p>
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
          <button
            class="scene-editor-secondary-action is-danger"
            data-testid="scene-editor-confirm-discard"
            type="button"
            disabled={confirmSaving || saving || imageUploadBusy}
            onclick={confirmDiscardAndProceed}
          >
            Отменить изменения
          </button>
          <button
            class="scene-editor-secondary-action"
            data-testid="scene-editor-confirm-cancel"
            type="button"
            disabled={confirmSaving}
            onclick={cancelPendingAction}
          >
            Остаться
          </button>
        </div>
      </DialogPanel>
    </div>
  {/if}
</section>

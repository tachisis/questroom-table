// What was open in the scene editor when the master left it by a button for another section. The editor opens it again,
// whatever way the master comes back: «Вернуться к сцене», the menu or «Назад».
import type { EditorTab, FormSnapshot } from './types.ts'

export interface EditorPlace {
  tab: EditorTab
  // null for a new scene that was never saved
  id: string | null
  // What was typed and could not be saved: a new scene, or one whose title was erased
  unsaved: Partial<FormSnapshot> | null
  // The new scene may be in the database already: see createFailed in SceneEditorScreen
  createFailed?: boolean
  // The master went to «Материалы» for the sake of this scene. The new location, once it is saved, is chosen in it.
  errand?: { sceneTitle: string; wantsLocation: boolean; isLive: boolean; location: { id: string } | null }
}

// 'new', or the id of the location to edit
type LocationRequest = 'new' | { id: string }

let place = $state.raw<EditorPlace | null>(null)
let locationRequest: LocationRequest | null = null

// The typed text is only in memory: the browser asks before a reload or closing the tab
function askBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
}

function setPlace(next: EditorPlace | null) {
  place = next
  if (next?.unsaved) window.addEventListener('beforeunload', askBeforeUnload)
  else window.removeEventListener('beforeunload', askBeforeUnload)
}

export const editorPlace = {
  get errand() {
    return place?.errand ?? null
  },
  remember(next: EditorPlace, request: LocationRequest | null = null) {
    setPlace(next)
    locationRequest = request
  },
  // For the editor, once its data is read. Until then the place stays: a failed load must not lose the text.
  get current() {
    return place
  },
  forget() {
    setPlace(null)
    locationRequest = null
  },
  takeLocationRequest() {
    const request = locationRequest
    locationRequest = null
    return request
  },
  locationCreated(id: string) {
    if (place?.errand?.wantsLocation) setPlace({ ...place, errand: { ...place.errand, location: { id } } })
  },
  locationDeleted(id: string) {
    if (place?.errand?.location?.id === id) setPlace({ ...place, errand: { ...place.errand, location: null } })
  },
}

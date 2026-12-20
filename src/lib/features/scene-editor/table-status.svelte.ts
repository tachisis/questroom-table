// What is on the table right now, as the scene editor last loaded it.
// The editor writes it; App passes it to the header link and the bottom bar of the editor page.
export interface SceneEditorTableStatus {
  loaded: boolean
  activeTitle: string
  mapLabel: string
  visiblePhotos: number
  totalPhotos: number
  npcNames: string[]
  editingActive: boolean
}

export const sceneEditorTableStatus = $state<SceneEditorTableStatus>({
  loaded: false,
  activeTitle: '',
  mapLabel: '',
  visiblePhotos: 0,
  totalPhotos: 0,
  npcNames: [],
  editingActive: false,
})

export function resetSceneEditorTableStatus() {
  Object.assign(sceneEditorTableStatus, {
    loaded: false,
    activeTitle: '',
    mapLabel: '',
    visiblePhotos: 0,
    totalPhotos: 0,
    npcNames: [],
    editingActive: false,
  })
}

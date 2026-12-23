// Copies the photos of a scene into its copy, one by one, after the scene itself exists: files of Storage
// cannot be copied in the transaction of copy_scene (docs/scene-editor.md, «Копирование сцены»).
import { copySceneEditorPhoto, type SceneEditorPhoto } from '../../repositories/scene-editor.ts'
import { supabase } from '../../supabase/client.ts'

export class ScenePhotoCopy {
  // The new scene; null when nothing is being copied and nothing is missing
  sceneId = $state<string | null>(null)
  done = $state(0)
  total = $state(0)
  running = $state(false)
  failed = $state.raw<SceneEditorPhoto[]>([])
  #run = 0

  get isUnfinished() {
    return this.running || this.failed.length > 0
  }

  async start(sceneId: string, photos: SceneEditorPhoto[], oncopied: (photo: SceneEditorPhoto) => void) {
    const run = ++this.#run
    this.sceneId = sceneId
    this.done = 0
    this.total = photos.length
    this.failed = []
    this.running = photos.length > 0
    const failed: SceneEditorPhoto[] = []
    for (const photo of photos) {
      try {
        const copy = await copySceneEditorPhoto(supabase, photo, sceneId)
        if (run !== this.#run) return
        this.done += 1
        oncopied(copy)
      } catch (error) {
        console.error(error)
        if (run !== this.#run) return
        failed.push(photo)
      }
    }
    this.failed = failed
    this.running = false
  }

  // Only the ones that are missing
  retry(oncopied: (photo: SceneEditorPhoto) => void) {
    if (this.sceneId && !this.running) return this.start(this.sceneId, this.failed, oncopied)
  }

  // The master left: the photo in progress is finished, the rest are not started
  abandon() {
    this.#run += 1
    this.sceneId = null
    this.running = false
    this.failed = []
  }
}

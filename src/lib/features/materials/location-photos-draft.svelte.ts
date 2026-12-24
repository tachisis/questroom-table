// Photos in the form of a location: every change is saved at once, one after another, a caption when the field is left.
// The list is read again after each change, also after a failed one.
import { SvelteMap } from 'svelte/reactivity'
import {
  addLocationPhoto,
  deleteLocationPhoto,
  setLocationPhotoOpen,
  updateLocationPhoto,
  type LocationPhoto,
} from '../../repositories/location-photos.ts'
import { reorderItems } from '../../repositories/locations.ts'
import { supabase } from '../../supabase/client.ts'
import { prepareImage } from '../scene-editor/image-processing.ts'
import { describeError, OLD_FILE_WARNING } from './describe-error.ts'

// Same limits as for the photos of a scene (docs/decisions.md, 2026-12-15)
const PHOTO_LIMITS = { maxBytes: 51_200, maxDimension: 1920 }

export class LocationPhotosDraft {
  error = $state('')
  // Changes that wait or run. A caption saved on blur must not disable the button that is being pressed:
  // the press goes into the queue.
  #changes = $state(0)
  #locked = $state(false)
  // Captions that are being typed or were not saved, by photo: a reread must not wipe them
  #captions = new SvelteMap<string, string>()
  #queue = Promise.resolve()
  #photos: () => LocationPhoto[]
  #reload: () => Promise<void>

  constructor(photos: () => LocationPhoto[], reload: () => Promise<void>) {
    this.#photos = photos
    this.#reload = reload
  }

  get isBusy() {
    return this.#changes > 0
  }
  get isLocked() {
    return this.#locked
  }
  get isDirty() {
    return this.#photos().some((photo) => this.#captions.has(photo.id))
  }

  caption = (photo: LocationPhoto) => this.#captions.get(photo.id) ?? photo.caption
  typeCaption = (photo: LocationPhoto, text: string) => void this.#captions.set(photo.id, text)
  discard = () => this.#captions.clear()

  // Resolves to false when something is still not saved: the text stays in its field
  save = async (): Promise<boolean> => {
    for (const photo of this.#photos()) if (!(await this.saveCaption(photo))) return false
    return true
  }

  saveCaption = async (photo: LocationPhoto): Promise<boolean> => {
    const typed = this.#captions.get(photo.id)
    if (typed === undefined) return true
    const caption = typed.trim()
    if (caption === this.#photos().find((item) => item.id === photo.id)?.caption) {
      this.#captions.delete(photo.id)
      return true
    }
    this.error = ''
    return this.#change(() => updateLocationPhoto(supabase, photo.id, { caption }), {
      lock: false,
      settle: () => {
        // Not when the field was typed in again while the first text was being saved
        if (this.#captions.get(photo.id) === typed) this.#captions.delete(photo.id)
      },
    })
  }

  upload = (locationId: string, files: File[]) => {
    this.error = ''
    return this.#change(async () => {
      for (const file of files) {
        await addLocationPhoto(supabase, locationId, await prepareImage(file, PHOTO_LIMITS), this.#photos())
        await this.#reload()
      }
    })
  }

  move = (photo: LocationPhoto, direction: -1 | 1) => {
    this.error = ''
    return this.#change(async () => {
      for (const changed of reorderItems(this.#photos(), photo.id, direction))
        await updateLocationPhoto(supabase, changed.id, { sort_order: changed.sort_order })
    })
  }

  setOpen = (photo: LocationPhoto, isOpen: boolean) => {
    this.error = ''
    return this.#change(() => setLocationPhotoOpen(supabase, photo.id, isOpen))
  }

  remove = (photo: LocationPhoto) => {
    this.error = ''
    return this.#change(async () => {
      if (!(await deleteLocationPhoto(supabase, photo))) this.error = OLD_FILE_WARNING
    })
  }

  // `settle` runs after the reread, while the form still counts as busy: leaving that waits must see its result
  async #change(
    change: () => Promise<unknown>,
    { lock = true, settle = () => {} }: { lock?: boolean; settle?: () => void } = {},
  ): Promise<boolean> {
    this.#changes += 1
    if (lock) this.#locked = true
    let done = false
    this.#queue = this.#queue.then(async () => {
      try {
        await change()
        done = true
      } catch (cause) {
        this.error = describeError(cause)
      }
      await this.#reload()
    })
    await this.#queue
    if (done) settle()
    this.#changes -= 1
    if (!this.#changes) this.#locked = false
    return done
  }
}

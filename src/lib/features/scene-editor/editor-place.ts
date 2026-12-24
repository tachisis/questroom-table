// What was open in the scene editor when the master left it for another section by its own button: coming back,
// also with «Назад», opens the same entry
import type { EditorTab } from './types.ts'

export interface EditorPlace {
  tab: EditorTab
  id: string
}

let place: EditorPlace | null = null

export function rememberEditorPlace(next: EditorPlace) {
  place = next
}

export function takeEditorPlace(): EditorPlace | null {
  const remembered = place
  place = null
  return remembered
}

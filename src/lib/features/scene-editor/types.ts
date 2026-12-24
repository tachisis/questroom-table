// Shapes the scene editor screen passes to its navigator, forms and summary
import type { NpcStats } from './validation.ts'

export type EditorTab = 'scenes' | 'npcs' | 'history'
export type SceneStatus = 'ready' | 'active' | 'completed'

// Everything the open form holds; an NPC uses title for its full name
export interface FormSnapshot {
  title: string
  alias: string
  sceneLineText: string
  masterNotes: string
  locationId: string
  selectedMapId: string
  mapHidden: boolean
  stats: NpcStats
}

export interface EditorTabItem {
  id: EditorTab
  label: string
  count?: number
  createLabel?: string
}

export interface NavigatorEntry {
  id: string
  title: string
  meta: string
  when: string
  live: boolean
  status?: string
  imageUrl?: string | null
  showImage: boolean
  // For the filter by location: its id, or the title of a deleted one
  locationKey?: string
}

export interface LocationOption {
  id: string
  title: string
}

export interface MapItem {
  id: string
  number: number
  label: string
  previewUrl: string | null
}

export interface PhotoItem {
  id: string
  caption: string
  previewUrl: string | null
  hidden: boolean
  canDelete: boolean
  deleteReason: string
  // Of the location, not of the scene itself: only in the history of a scene
  ofLocation?: boolean
}

export interface NpcOption {
  id: string
  name: string
  occupation: string
  portraitUrl: string | null
  selected: boolean
  // In the scene, but players do not see it (docs/map.md)
  ambush?: boolean
}

export interface UsageItem {
  id: string
  title: string
  status: SceneStatus
}

export interface SaveIndicator {
  tone: 'saved' | 'saving' | 'error' | 'draft' | 'dirty'
  text: string
  at: string
}

export type { NpcStats }

// Right column of the editor
export type SummaryStatus = 'active' | 'ready' | 'completed' | 'draft' | 'none'
export interface SummaryPreview {
  mapUrl: string | null
  mapLabel: string
  sceneLineText: string
}
export interface SummaryUsage {
  label: string
  items: UsageItem[]
}
export interface SummaryAction {
  kind: 'start' | 'restore'
  disabled: boolean
  note: string
}
export interface SummaryCopy {
  disabled: boolean
  error: string
  // A completed scene whose location is deleted: the copy needs another one
  needsLocation: boolean
}

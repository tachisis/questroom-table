// Reads what a completed scene looked like from its history snapshot, not from the live rows:
// NPCs, locations and maps stay editable after the scene ends.
export interface HistorySnapshotNpc {
  id: string
  name: string
  alias: string
  occupation: string
  portraitPath: string | null
}

// The snapshot remembers which photos the location had, how they were called and who saw them; the photos themselves
// are not kept: a deleted one leaves history as well
export interface HistorySnapshotLocationPhoto {
  id: string
  caption: string
  hidden: boolean
}

export interface HistorySnapshotView {
  locationTitle: string
  map: { id: string; label: string; storagePath: string } | null
  npcs: HistorySnapshotNpc[]
  locationPhotos: HistorySnapshotLocationPhoto[]
}

type Row = Record<string, unknown>

function isRow(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function text(row: Row | undefined, key: string): string {
  const value = row?.[key]
  return typeof value === 'string' ? value : ''
}

export function readHistorySnapshot(snapshot: unknown): HistorySnapshotView | null {
  if (!isRow(snapshot)) return null
  const location = isRow(snapshot.location) ? snapshot.location : undefined
  const map = isRow(snapshot.selected_map) ? snapshot.selected_map : undefined
  const npcs = Array.isArray(snapshot.npcs) ? snapshot.npcs : []
  const locationPhotos = Array.isArray(snapshot.location_photos) ? snapshot.location_photos : []
  return {
    locationTitle: text(location, 'title'),
    map: map ? { id: text(map, 'id'), label: text(map, 'label'), storagePath: text(map, 'storage_path') } : null,
    npcs: npcs.filter(isRow).map((item) => {
      const npc = isRow(item.npc) ? item.npc : undefined
      return {
        id: text(item, 'npc_id') || text(npc, 'id'),
        name: text(npc, 'name'),
        alias: text(npc, 'alias'),
        occupation: text(npc, 'occupation'),
        portraitPath: text(npc, 'portrait_path') || null,
      }
    }),
    locationPhotos: locationPhotos.filter(isRow).map((photo) => ({
      id: text(photo, 'id'),
      caption: text(photo, 'caption'),
      hidden: photo.is_open_to_players !== true,
    })),
  }
}

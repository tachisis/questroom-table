// What the master has chosen and typed in the panel. Kept by the table: a press outside closes the panel,
// and it must open again as it was, also with a note that has not reached the server.
import type { ProfileId } from '../../repositories/profiles.ts'
import { gameTable } from '../../stores/game-table.svelte.ts'
import { NoteDraft } from './note-draft.svelte.ts'
import { StatReason } from './stat-reason.svelte.ts'

export type MasterPanelTab = 'scene' | 'stats' | 'handouts' | 'notes'

export class MasterPanelState {
  tab = $state<MasterPanelTab>('scene')
  excluded = $state<ProfileId[]>([])
  readonly reason = new StatReason()
  readonly notes = new NoteDraft(
    (sceneId, value) => gameTable.saveSceneNotes(sceneId, value),
    (error) => gameTable.reportError(error),
  )

  // Another scene starts with a fresh panel. The server refuses notes of a completed scene, so an unsaved one is dropped.
  startScene(sceneId: string | null) {
    this.notes.keepOnly(sceneId)
    this.tab = 'scene'
    this.excluded = []
    this.reason.clear()
  }

  dispose() {
    this.reason.clear()
    void this.notes.dispose()
  }
}

import type { ProfileId } from '../../repositories/profiles.ts'
import { auth } from '../../stores/auth.svelte.ts'
import { browserNoteStore } from './note-store.ts'
import { gameTable } from '../../stores/game-table.svelte.ts'
import { NoteDraft } from './note-draft.svelte.ts'
import { isViewingAsPlayer } from '../../view-as/view-as.ts'

// Both layouts can be mounted at once. Keep one queue across tab changes and rotations.
let draft: NoteDraft | undefined

export function createCardNotes(author: ProfileId) {
  return new NoteDraft(
    async (key, value) => {
      const [kind, id] = key.split(':')
      if (kind === 'npc') await gameTable.saveNpcNotes(id, value)
      else await gameTable.saveCharacterNotes(id, value)
    },
    (error) => gameTable.reportError(error),
    {
      canSend: () => auth.canSendAs(author),
      // What this browser keeps for the player is not what the player sees on their own device
      store: isViewingAsPlayer ? undefined : browserNoteStore(author, 'card'),
      load: (key) => {
        const [kind, id] = key.split(':')
        return gameTable.readNotes(kind === 'npc' ? 'npc' : 'character', id)
      },
    },
  )
}

export function getPlayerNotes(author: ProfileId) {
  return (draft ??= createCardNotes(author))
}

export function disposePlayerNotes() {
  void draft?.dispose()
  draft = undefined
}

// Sides of a conversation for the Storybook stories of the phone
import type { PhoneParty } from '../../repositories/phone.ts'

const party = (kind: PhoneParty['kind'], key: string, extra: Partial<PhoneParty> = {}): PhoneParty => ({
  key,
  kind,
  name: '',
  occupation: '',
  portrait_path: null,
  ...extra,
})

export const STORY_PARTIES = {
  anon: party('anon', 'anon'),
  player: party('player', 'player:den', { name: 'Борис Ветров' }),
  npc: party('npc', 'npc:1', { name: 'Василиса Ярцева', occupation: 'Билетёрша' }),
  unknown: party('unknown', 'contact:1', { number: '4821' }),
}

// Portraits come from the private Storage, so the stories show letters
export const STORY_ASSETS = { url: () => null }

// Another section may ask «Персонажи» to open one card: the address holds only the section
import { router } from '../../router/router.svelte.ts'
import type { ProfileId } from '../../repositories/profiles.ts'

export type RequestedCharacter = { profileId: ProfileId } | { npcId: string }

let requested: RequestedCharacter | null = null

export function openPlayerCharacter(profileId: ProfileId) {
  requested = { profileId }
  router.navigateTo('characters')
}

export function openNpcCharacter(npcId: string) {
  requested = { npcId }
  router.navigateTo('characters')
}

export function takeRequestedCharacter(): RequestedCharacter | null {
  const character = requested
  requested = null
  return character
}

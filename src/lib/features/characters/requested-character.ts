// Another section may ask «Персонажи» to open the card of a player: the address holds only the section
import { router } from '../../router/router.svelte.ts'
import type { ProfileId } from '../../repositories/profiles.ts'

let requested: ProfileId | null = null

export function openPlayerCharacter(profileId: ProfileId) {
  requested = profileId
  router.navigateTo('characters')
}

export function takeRequestedCharacter(): ProfileId | null {
  const profileId = requested
  requested = null
  return profileId
}

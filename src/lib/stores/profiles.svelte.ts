import type { Profile, ProfileId } from '../repositories/profiles.ts'

// The list from the previous visit: the login screen and a saved session show it until the server answers
const STORAGE_KEY = 'questroom.profiles'

function isProfile(value: unknown): value is Profile {
  if (typeof value !== 'object' || value === null) return false
  const { id, name, icon, iconSvg, email } = value as Record<string, unknown>
  return (
    typeof id === 'string' &&
    typeof name === 'string' &&
    (icon === null || typeof icon === 'string') &&
    (iconSvg === undefined || iconSvg === null || typeof iconSvg === 'string') &&
    typeof email === 'string'
  )
}

function readStoredList(): Profile[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) && stored.every(isProfile) ? stored : []
  } catch {
    return []
  }
}

let list = $state.raw<Profile[]>(readStoredList())

const master = $derived(list.find((profile) => profile.id === 'master') ?? null)
const players = $derived(list.filter((profile) => profile.id !== 'master' && !profile.isArchived))
const playerIds = $derived(players.map((player) => player.id))
const participants = $derived(master ? [master, ...players] : players)

export function setProfiles(value: Profile[]) {
  list = value
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
}

export const profiles = {
  get master() {
    return master
  },
  // Everyone in the game but the master, in the order that is the same on every screen
  get players() {
    return players
  },
  get playerIds() {
    return playerIds
  },
  // The master, then the players
  get participants() {
    return participants
  },
  isActive(id: ProfileId) {
    return participants.some((profile) => profile.id === id)
  },
  // Also a player removed from the game
  find(id: ProfileId) {
    return list.find((profile) => profile.id === id)
  },
  nameOf(id: ProfileId) {
    return list.find((profile) => profile.id === id)?.name ?? ''
  },
}

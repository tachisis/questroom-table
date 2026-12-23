import { listProfiles, type ProfileId } from '../repositories/profiles.ts'
import { AUTH_STORAGE_KEY, supabase } from '../supabase/client.ts'
import { AppError, toAppError } from '../supabase/errors.ts'
import { profiles, setProfiles } from './profiles.svelte.ts'
import { createReloader } from './reloader.ts'

export type AuthStatus = 'checking' | 'signed-out' | 'signed-in'

const PROFILE_STORAGE_KEY = 'questroom.profileId'

let status = $state<AuthStatus>('checking')
let profileId = $state<ProfileId | null>(null)
let connectionError = $state<AppError | null>(null)
let entryPending = $state(false)
let verificationVersion = 0
// supabase.removeChannel is async: see game-table.svelte.ts
let channelCount = 0

function clearProfile() {
  profileId = null
  localStorage.removeItem(PROFILE_STORAGE_KEY)
}

function handleSignedOut() {
  verificationVersion += 1
  status = 'signed-out'
  entryPending = false
  clearProfile()
  connectionError = null
}

function isConnectionError(error: AppError) {
  return error.kind === 'network' || error.kind === 'server'
}

export async function loadProfiles(): Promise<void> {
  setProfiles(await listProfiles(supabase))
}

export function initAuth() {
  entryPending = false
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') handleSignedOut()
  })

  // A saved session opens the section at once; getSession may wait for a token refresh over the network
  const hasStoredSession = localStorage.getItem(AUTH_STORAGE_KEY) !== null
  status = hasStoredSession ? 'signed-in' : 'checking'
  profileId = hasStoredSession ? localStorage.getItem(PROFILE_STORAGE_KEY) : null

  void (async () => {
    try {
      const { data: sessionData, error } = await supabase.auth.getSession()
      if (error) {
        const appError = toAppError(error)
        // the refresh could not reach the server: the session stays in storage
        if (isConnectionError(appError)) {
          status = 'signed-in'
          connectionError = appError
        } else handleSignedOut()
        return
      }
      if (!sessionData.session) return handleSignedOut()

      status = 'signed-in'
      void verifySession()
    } catch (error) {
      console.error(error)
      handleSignedOut()
    }
  })()

  return () => data.subscription.unsubscribe()
}

export async function verifySession(): Promise<void> {
  const version = ++verificationVersion
  try {
    const [userResult, list] = await Promise.all([supabase.auth.getUser(), listProfiles(supabase)])
    if (version !== verificationVersion) return
    setProfiles(list)

    if (userResult.error || !userResult.data.user?.email) {
      if (userResult.error) {
        const appError = toAppError(userResult.error)
        if (isConnectionError(appError)) {
          connectionError = appError
          return
        }
      }
      await supabase.auth.signOut({ scope: 'local' })
      handleSignedOut()
      return
    }

    const email = userResult.data.user.email.toLowerCase()
    const matchedProfileId = list.find((profile) => profile.email === email && !profile.isArchived)?.id
    if (!matchedProfileId) {
      await supabase.auth.signOut({ scope: 'local' })
      handleSignedOut()
      return
    }

    profileId = matchedProfileId
    localStorage.setItem(PROFILE_STORAGE_KEY, matchedProfileId)
    connectionError = null
    status = 'signed-in'
  } catch (error) {
    if (version !== verificationVersion) return
    const appError = toAppError(error)
    if (isConnectionError(appError)) {
      connectionError = appError
      return
    }
    await supabase.auth.signOut({ scope: 'local' })
    handleSignedOut()
  }
}

export async function signIn(selectedProfileId: ProfileId, password: string): Promise<void> {
  if (!profiles.find(selectedProfileId)) await loadProfiles()
  const email = profiles.find(selectedProfileId)?.email
  if (!email) throw new AppError('server', 'The selected profile has no email')

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const appError = toAppError(error)
    // Removed from the game while the login screen was open: the tile goes too
    if (appError.kind === 'not-found') await loadProfiles().catch(console.error)
    throw appError
  }

  // A guest gets no removed players, and their names are needed inside. The same list tells about a player removed
  // while the password was being typed. Without an answer the old list stays: the database lets nobody removed read.
  try {
    await loadProfiles()
  } catch (listError) {
    console.error(listError)
  }
  if (!profiles.isActive(selectedProfileId)) {
    await supabase.auth.signOut({ scope: 'local' })
    throw new AppError('not-found', 'The player is removed from the game')
  }

  verificationVersion += 1
  profileId = selectedProfileId
  localStorage.setItem(PROFILE_STORAGE_KEY, selectedProfileId)
  connectionError = null
  entryPending = true
  status = 'signed-in'
}

// The server ends the sessions of a player who got a new password. supabase-js drops a session that is gone.
async function checkSessionExists() {
  const { error } = await supabase.auth.getUser()
  if (error && !isConnectionError(toAppError(error))) await signOut()
}

// The list changes for everyone at once; a player who is no longer in it goes to the login screen
export function initProfileList(currentProfileId: ProfileId): () => void {
  const reloader = createReloader(
    () => listProfiles(supabase),
    (list) => {
      setProfiles(list)
      const checked = profiles.isActive(currentProfileId) ? checkSessionExists() : signOut()
      checked.catch(console.error)
    },
    console.error,
  )
  const reload = () => void reloader.reload()
  const channel = supabase
    .channel(`questroom-profile-list-${++channelCount}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profile_list_refresh' }, reload)
    // The server starts to listen to the table later than SUBSCRIBED: read once more when it does,
    // and after every reconnect
    .on('system', {}, (payload: { extension?: string; status?: string }) => {
      if (payload.extension === 'postgres_changes' && payload.status === 'ok') reload()
    })
  let stopped = false
  const subscribe = () => {
    if (!stopped) channel.subscribe()
  }
  // A channel opened without a token is a guest's and stays silent (docs/architecture.md)
  supabase.realtime.setAuth().then(subscribe, subscribe)

  return () => {
    stopped = true
    reloader.dispose()
    void supabase.removeChannel(channel)
  }
}

export function completeSignInTransition() {
  entryPending = false
}

export async function signOut(): Promise<void> {
  verificationVersion += 1
  entryPending = false
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  handleSignedOut()
  if (error) throw toAppError(error)
}

export const auth = {
  loadProfiles,
  signIn,
  signOut,
  verifySession,
  completeSignInTransition,
  get status() {
    return status
  },
  get profileId() {
    return profileId
  },
  emailFor(id: ProfileId) {
    return profiles.find(id)?.email ?? ''
  },
  get connectionError() {
    return connectionError
  },
  get entryPending() {
    return entryPending
  },
}

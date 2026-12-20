import { MASTER, PLAYERS, type ProfileId } from '../auth/profiles.ts'
import { listProfileEmails } from '../repositories/profiles.ts'
import { AUTH_STORAGE_KEY, supabase } from '../supabase/client.ts'
import { AppError, toAppError } from '../supabase/errors.ts'

export type AuthStatus = 'checking' | 'signed-out' | 'signed-in'

const PROFILE_STORAGE_KEY = 'questroom.profileId'
const PROFILE_IDS = [MASTER, ...PLAYERS].map((profile) => profile.id)

let status = $state<AuthStatus>('checking')
let profileId = $state<ProfileId | null>(null)
let connectionError = $state<AppError | null>(null)
let entryPending = $state(false)
let profileEmails: Record<string, string> = {}
let verificationVersion = 0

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

function getStoredProfileId() {
  const storedProfileId = localStorage.getItem(PROFILE_STORAGE_KEY)
  return PROFILE_IDS.find((candidate) => candidate === storedProfileId) ?? null
}

function isConnectionError(error: AppError) {
  return error.kind === 'network' || error.kind === 'server'
}

export async function loadProfiles(): Promise<Record<string, string>> {
  profileEmails = await listProfileEmails(supabase)
  return profileEmails
}

export function initAuth() {
  entryPending = false
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') handleSignedOut()
  })

  // A saved session opens the section at once; getSession may wait for a token refresh over the network
  const hasStoredSession = localStorage.getItem(AUTH_STORAGE_KEY) !== null
  status = hasStoredSession ? 'signed-in' : 'checking'
  profileId = hasStoredSession ? getStoredProfileId() : null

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
    const [userResult, emails] = await Promise.all([supabase.auth.getUser(), listProfileEmails(supabase)])
    if (version !== verificationVersion) return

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
    const matchedProfileId = PROFILE_IDS.find((candidate) => emails[candidate] === email)
    if (!matchedProfileId) {
      await supabase.auth.signOut({ scope: 'local' })
      handleSignedOut()
      return
    }

    profileEmails = emails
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
  if (!profileEmails[selectedProfileId]) await loadProfiles()
  const email = profileEmails[selectedProfileId]
  if (!email) throw new AppError('server', 'The selected profile has no email')

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw toAppError(error)

  verificationVersion += 1
  profileId = selectedProfileId
  localStorage.setItem(PROFILE_STORAGE_KEY, selectedProfileId)
  connectionError = null
  entryPending = true
  status = 'signed-in'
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
    return profileEmails[id] ?? ''
  },
  get connectionError() {
    return connectionError
  },
  get entryPending() {
    return entryPending
  },
}

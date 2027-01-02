import { getCurrentProfileId, listProfiles, type ProfileId } from '../repositories/profiles.ts'
import { onConnectionDoubt } from '../supabase/connection.ts'
import { forgetRefreshFailure, hasStoredSession, isServerReachable, supabase } from '../supabase/client.ts'
import { AppError, isSessionOver, toAppError } from '../supabase/errors.ts'
import { openChannel } from '../supabase/realtime.ts'
import { profiles, setProfiles } from './profiles.svelte.ts'
import { forgetLastRead } from './last-read.ts'
import { createReloader } from './reloader.ts'
import { isViewingAsPlayer, leaveViewAs, viewedPlayerId, type ViewProblem } from '../view-as/view-as.ts'

export type AuthStatus = 'checking' | 'signed-out' | 'signed-in'

const PROFILE_STORAGE_KEY = 'questroom.profileId'

let status = $state<AuthStatus>('checking')
let profileId = $state<ProfileId | null>(null)
let connectionError = $state<AppError | null>(null)
let entryPending = $state(false)
let viewProblem = $state<ViewProblem | null>(null)
// The server has answered to this session since the page was opened
let verified = $state(false)
let checking = false
// Grows when the connection is back. The section under the message stays with everything typed in it, and a screen
// that does not repeat its reads by itself reads again
let reconnections = $state(0)
let verificationVersion = 0
// ponytail: fixed delay, no backoff, as in reloader.ts
const RETRY_DELAY_MS = 5000
let retryTimer: ReturnType<typeof setTimeout> | undefined
// supabase.removeChannel is async: see game-table.svelte.ts
let channelCount = 0

function clearProfile() {
  profileId = null
  localStorage.removeItem(PROFILE_STORAGE_KEY)
}

function handleSignedOut() {
  verificationVersion += 1
  clearTimeout(retryTimer)
  status = 'signed-out'
  entryPending = false
  forgetLastRead()
  clearProfile()
  connectionError = null
  verified = false
  // The next one to sign in here may be anybody
  if (isViewingAsPlayer) leaveViewAs()
}

function isConnectionError(error: AppError) {
  return error.kind === 'network' || error.kind === 'server'
}

// The section stays open under the strip «Нет связи» and works by itself when the server answers again
function waitForConnection(error: AppError) {
  connectionError = error
  clearTimeout(retryTimer)
  retryTimer = setTimeout(() => void verifySession(), RETRY_DELAY_MS)
}

// Something has failed on the open page. One failed request is not a lost connection yet: the server is asked first
function checkConnection(error?: AppError) {
  if (status !== 'signed-in' || connectionError) return
  if (error) waitForConnection(error)
  else if (!checking) void askServer()
}

// The participants are not read here: the sections that follow the list would read again, fail again and start the
// next check, in a loop
async function askServer() {
  checking = true
  const reachable = await isServerReachable()
  // The check of the session may take long: a failure that comes meanwhile is checked again
  checking = false
  if (status !== 'signed-in' || connectionError) return
  if (!reachable) return waitForConnection(new AppError('network', 'The server does not answer'))
  // The server is there, but the session may be over
  forgetRefreshFailure()
  try {
    await checkSessionExists()
  } catch (error) {
    const appError = toAppError(error)
    if (isConnectionError(appError)) waitForConnection(appError)
    else console.error(appError)
  }
}

export async function loadProfiles(): Promise<void> {
  setProfiles(await listProfiles(supabase))
}

export function initAuth() {
  entryPending = false
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') handleSignedOut()
  })
  const stopListening = onConnectionDoubt(checkConnection, () => connectionError !== null)
  const loseConnection = () => checkConnection(new AppError('network', 'The browser is offline'))
  const tryConnection = () => {
    if (connectionError) void verifySession()
  }
  window.addEventListener('offline', loseConnection)
  window.addEventListener('online', tryConnection)

  // A saved session opens the section at once; getSession may wait for a token refresh over the network
  const hasSession = hasStoredSession()
  status = hasSession ? 'signed-in' : 'checking'
  // A tab «Глазами игрока» waits for the check: until then nobody knows that the answers are the player's
  profileId = hasSession && !isViewingAsPlayer ? localStorage.getItem(PROFILE_STORAGE_KEY) : null

  void (async () => {
    try {
      const { data: sessionData, error } = await supabase.auth.getSession()
      if (error) {
        const appError = toAppError(error)
        // the refresh could not reach the server: the session stays in storage
        if (isConnectionError(appError)) {
          status = 'signed-in'
          waitForConnection(appError)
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

  return () => {
    clearTimeout(retryTimer)
    window.removeEventListener('offline', loseConnection)
    window.removeEventListener('online', tryConnection)
    stopListening()
    data.subscription.unsubscribe()
  }
}

export async function verifySession(): Promise<void> {
  const version = ++verificationVersion
  clearTimeout(retryTimer)
  forgetRefreshFailure()
  try {
    const user = supabase.auth.getUser()
    // While the connection is lost, one attempt is one request: the list is read only after an answer
    if (connectionError) {
      const { error } = await user
      if (version !== verificationVersion) return
      if (error && !isSessionOver(error)) throw error
    }
    const [userResult, listResult] = await Promise.all([
      user,
      listProfiles(supabase).then(
        (list) => ({ list, error: null }),
        (error: unknown) => ({ list: null, error }),
      ),
    ])
    if (version !== verificationVersion) return
    if (userResult.error) {
      if (isSessionOver(userResult.error)) return await endSession()
      throw userResult.error
    }
    if (!listResult.list) throw listResult.error
    const { list } = listResult
    setProfiles(list)

    const email = userResult.data.user.email?.toLowerCase()
    const matchedProfileId = list.find((profile) => profile.email === email && !profile.isArchived)?.id
    if (!matchedProfileId) return await endSession()

    if (viewedPlayerId) {
      // Only the master looks as a player
      if (matchedProfileId !== 'master') return leaveViewAs()
      if (!profiles.isActive(viewedPlayerId)) return stopView('no-player')
      const answeredAs = await getCurrentProfileId(supabase)
      if (version !== verificationVersion) return
      if (answeredAs !== viewedPlayerId) return stopView('not-applied')
    }
    const shownProfileId = viewedPlayerId ?? matchedProfileId
    if (profileId && profileId !== shownProfileId) forgetLastRead()
    profileId = shownProfileId
    localStorage.setItem(PROFILE_STORAGE_KEY, matchedProfileId)
    if (connectionError) reconnections += 1
    connectionError = null
    verified = true
    status = 'signed-in'
  } catch (error) {
    if (version !== verificationVersion) return
    waitForConnection(toAppError(error))
  }
}

// Nothing of the site stays behind the notice: with the rights of the master it would look like the player's
function stopView(problem: ViewProblem) {
  viewProblem = problem
  profileId = null
  connectionError = null
  forgetLastRead()
}

async function endSession() {
  await supabase.auth.signOut({ scope: 'local' })
  handleSignedOut()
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
  clearTimeout(retryTimer)
  profileId = selectedProfileId
  localStorage.setItem(PROFILE_STORAGE_KEY, selectedProfileId)
  connectionError = null
  verified = true
  entryPending = true
  status = 'signed-in'
}

// The server ends the sessions of a player who got a new password. supabase-js drops a session that is gone.
async function checkSessionExists() {
  const { error } = await supabase.auth.getUser()
  if (!error) return
  if (isSessionOver(error)) return signOut()
  throw toAppError(error)
}

// The list changes for everyone at once; a player who is no longer in it goes to the login screen
export function initProfileList(currentProfileId: ProfileId): () => void {
  const reloader = createReloader(
    () => listProfiles(supabase),
    (list) => {
      setProfiles(list)
      if (isViewingAsPlayer && !profiles.isActive(currentProfileId)) return stopView('no-player')
      const checked = profiles.isActive(currentProfileId) ? checkSessionExists() : signOut()
      checked.catch(console.error)
    },
    console.error,
  )
  const reload = () => void reloader.reload()
  const closeChannel = openChannel(supabase, `questroom-profile-list-${++channelCount}`, {
    listen: (channel) =>
      channel
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profile_list_refresh' }, reload)
        // The server starts to listen to the table later than SUBSCRIBED: read once more when it does,
        // and after every reconnect
        .on('system', {}, (payload: { extension?: string; status?: string }) => {
          if (payload.extension === 'postgres_changes' && payload.status === 'ok') reload()
        }),
  })

  return () => {
    reloader.dispose()
    closeChannel()
  }
}

export function completeSignInTransition() {
  entryPending = false
}

export async function signOut(): Promise<void> {
  verificationVersion += 1
  clearTimeout(retryTimer)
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
  // The server has answered, and nothing has failed since then
  get isConnected() {
    return verified && connectionError === null
  },
  // Something that has waited may be sent: its author is signed in, and the connection is there
  canSendAs(id: ProfileId) {
    return profileId === id && connectionError === null && !isViewingAsPlayer
  },
  get reconnections() {
    return reconnections
  },
  // Instead of the site in a tab «Глазами игрока»
  get viewProblem() {
    return viewProblem
  },
  get entryPending() {
    return entryPending
  },
}

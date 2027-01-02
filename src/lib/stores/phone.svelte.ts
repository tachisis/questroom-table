// The character phone: unread messages for the whole site and the phone that is open now (docs/phone.md).
// phone_refresh is a signal to re-read through the repository, as everywhere (docs/architecture.md).
import type { ProfileId } from '../repositories/profiles.ts'
import { listTableNpcs, type TableNpc } from '../repositories/game-table.ts'
import {
  deletePhoneMessage,
  isLaterMessage,
  listPhoneBooks,
  listPhoneContacts,
  listPhoneMessages,
  listPhoneThreads,
  listUnreadPhoneMessages,
  markPhoneThreadRead,
  savePhoneContact,
  sendPhoneMessage,
  setPhoneContact,
  type PhoneBookEntry,
  type PhoneConversation,
  type PhoneMessage,
  type PhoneParty,
  type PhonePartyKey,
  type PhoneThread,
  type UnreadPhoneMessage,
} from '../repositories/phone.ts'
import { supabase } from '../supabase/client.ts'
import { openChannel } from '../supabase/realtime.ts'
import { isWriteRefused, toAppError } from '../supabase/errors.ts'
import { profiles } from './profiles.svelte.ts'
import { createReloader, type Reloader } from './reloader.ts'
import { isViewingAsPlayer, signalRecipient } from '../view-as/view-as.ts'

const PAGE_SIZE = 50
const MARK_READ_RETRY_MS = 5000

// 'master' (the anonym and all NPCs), 'player:<id>' or 'npc:<id>'
export type PhoneOwner = string
export type PhoneScreen = 'messages' | 'contacts' | 'add' | 'compose' | 'chat'

// «Новое сообщение» of the master's phone. from: 'anon' or an NPC id; to is empty until the master chooses
export interface NewPhoneMessage {
  from: string
  to: ProfileId | 'all' | ''
  text: string
}

export interface PendingPhoneMessage extends PhoneMessage {
  threadKey: string
  self: PhonePartyKey
  peer: PhonePartyKey
  status: 'sending' | 'failed'
}

interface Chat {
  self: PhonePartyKey
  peer: PhonePartyKey
  // Known from the list before the messages arrive
  peerInfo: PhoneParty
  selfInfo: PhoneParty | null
  data: PhoneConversation | null
}

// removeChannel is async: a new session in the same tick must not get the old channel back
let channelCount = 0
let session = 0

let profileId = $state<ProfileId | null>(null)
let unread = $state<UnreadPhoneMessage[]>([])
let dismissedIds = $state<string[]>([])
// null until read: «not in the book» must not be claimed before that
let books = $state<PhoneBookEntry[] | null>(null)
// Grows by one when something new arrives; PhoneLayer plays the sound
let incomingCount = $state(0)
let unreadLoaded = false
const seenIncomingIds = new Set<string>()

let owner = $state<PhoneOwner | null>(null)
let ownerName = $state('')
let screen = $state<PhoneScreen>('messages')
let threads = $state<PhoneThread[] | null>(null)
let contacts = $state<PhoneParty[] | null>(null)
let npcs = $state<TableNpc[] | null>(null)
let chat = $state<Chat | null>(null)
let loadingOlder = $state(false)
let connectionLost = $state(false)
let notice = $state('')
let drafts = $state<Record<string, string>>({})
// Names being typed for contacts, by conversation
let nameDrafts: Record<string, string> = {}
let pending = $state<PendingPhoneMessage[]>([])
// Whom an empty form writes from: the NPC on the master's card when the phone was opened, otherwise the anonym
let defaultSender = 'anon'
let newMessage = $state<NewPhoneMessage>(emptyNewMessage())
let sendingNewMessage = $state(false)
// Ids of the last attempt: pressing «Отправить» again after a lost answer must not send the same text twice
let newMessageAttempt: { key: string; recipients: { id: string; to: PhonePartyKey }[] } | null = null
let opener: HTMLElement | null = null

let markedMessageId = ''
let markRetryTimer: ReturnType<typeof setTimeout> | undefined
// Messages of one conversation go one at a time and keep their order
const sendQueues = new Map<string, Promise<void>>()

const noop: Reloader = { reload: async () => {}, dispose: () => {} }
let unreadReloader = noop
let booksReloader = noop
let threadsReloader = noop
let contactsReloader = noop
let npcsReloader = noop
let chatReloader = noop

function emptyNewMessage(): NewPhoneMessage {
  return { from: defaultSender, to: '', text: '' }
}

const isViewing = () => profileId === 'master' && !!owner?.startsWith('player:')
// The master's phone starts conversations as the anonym
const ownSide = (): PhonePartyKey => (owner === 'master' ? 'anon' : (owner ?? ''))
const threadKeyOf = (self: PhonePartyKey, peer: PhonePartyKey) => `${self}|${peer}`

function reportReadError(error: unknown) {
  console.error(error)
  connectionLost = true
}

// The other side or the phone's NPC is gone: a retry will not bring it back
function isGone(error: unknown) {
  return toAppError(error).kind === 'server'
}

function noteIncoming(ids: string[], silent: boolean) {
  const fresh = ids.filter((id) => !seenIncomingIds.has(id))
  for (const id of fresh) seenIncomingIds.add(id)
  // The master's own tab sounds already, and a message to the player is not news to the master
  if (fresh.length && !silent && !isViewingAsPlayer) incomingCount += 1
}

function reloadAll() {
  for (const reloader of [
    unreadReloader,
    booksReloader,
    threadsReloader,
    contactsReloader,
    npcsReloader,
    chatReloader,
  ]) {
    void reloader.reload()
  }
}

function disposePhoneReloaders() {
  for (const reloader of [threadsReloader, contactsReloader, npcsReloader, chatReloader]) reloader.dispose()
  threadsReloader = contactsReloader = npcsReloader = chatReloader = noop
  clearTimeout(markRetryTimer)
}

export function initPhone(currentProfileId: ProfileId) {
  session += 1
  profileId = currentProfileId

  unreadReloader = createReloader(
    () => listUnreadPhoneMessages(supabase),
    (value) => {
      // What piled up before the visit arrives silently
      noteIncoming(
        value.map((message) => message.id),
        !unreadLoaded,
      )
      unreadLoaded = true
      unread = value
    },
    console.error,
  )
  if (currentProfileId === 'master') {
    booksReloader = createReloader(
      () => listPhoneBooks(supabase),
      (value) => (books = value),
      console.error,
    )
  }

  const closeChannel = openChannel(supabase, `questroom-phone-${++channelCount}`, {
    listen: (channel) =>
      channel
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'phone_refresh',
            filter: `recipient=eq.${signalRecipient(currentProfileId)}`,
          },
          reloadAll,
        )
        // SUBSCRIBED comes a few seconds before the server starts to listen to the table: a message sent in between
        // gives no signal, so read once more when it does
        .on('system', {}, (payload: { extension?: string; status?: string }) => {
          if (payload.extension === 'postgres_changes' && payload.status === 'ok') reloadAll()
        }),
    // Signals missed while disconnected are lost: read everything again
    onStatus: (status) => {
      if (status === 'SUBSCRIBED') reloadAll()
    },
  })
  reloadAll()
  document.addEventListener('visibilitychange', markChatRead)

  return () => {
    session += 1
    document.removeEventListener('visibilitychange', markChatRead)
    closeChannel()
    closePhone()
    unreadReloader.dispose()
    booksReloader.dispose()
    unreadReloader = booksReloader = noop
    // The next participant on this device must not find anything of the previous one
    profileId = null
    unread = []
    unreadLoaded = false
    dismissedIds = []
    books = null
    drafts = {}
    nameDrafts = {}
    pending = []
    newMessage = emptyNewMessage()
    sendingNewMessage = false
    newMessageAttempt = null
    seenIncomingIds.clear()
    sendQueues.clear()
  }
}

// writeFrom: an NPC id, the master's phone opens on «Новое сообщение» from this NPC
function openPhone(target: { owner: PhoneOwner; name?: string; opener?: HTMLElement | null; writeFrom?: string }) {
  disposePhoneReloaders()
  owner = target.owner
  ownerName = target.name ?? ''
  opener = target.opener ?? null
  screen = 'messages'
  threads = null
  contacts = null
  npcs = null
  chat = null
  notice = ''
  connectionLost = false

  const phoneOwner = target.owner
  const handleError = (error: unknown) => {
    // Only an NPC's phone can disappear; the own one stays and the reloader tries again after a pause
    if (isGone(error) && phoneOwner.startsWith('npc:')) closePhone()
    else reportReadError(error)
  }
  threadsReloader = createReloader(
    () => listPhoneThreads(supabase, phoneOwner),
    (value) => {
      threads = value
      connectionLost = false
    },
    handleError,
  )
  contactsReloader = createReloader(
    () => listPhoneContacts(supabase, phoneOwner === 'master' ? 'anon' : phoneOwner),
    (value) => {
      contacts = sortContacts(value)
      connectionLost = false
    },
    handleError,
  )
  void threadsReloader.reload()
  void contactsReloader.reload()

  defaultSender = target.writeFrom ?? 'anon'
  if (target.writeFrom) {
    // An unfinished text stays, but goes from the NPC the master has just chosen
    if (!sendingNewMessage) newMessage.from = target.writeFrom
    showScreen('compose')
  }
}

// Players in the order of the table, then the anonym (its name is empty) and everyone else by name
function sortContacts(value: PhoneParty[]) {
  const place = (party: PhoneParty) => {
    const index = profiles.playerIds.findIndex((id) => party.key === `player:${id}`)
    return index < 0 ? profiles.playerIds.length : index
  }
  return [...value].sort(
    (a, b) =>
      place(a) - place(b) || a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' }) || (a.key < b.key ? -1 : 1),
  )
}

function closePhone() {
  disposePhoneReloaders()
  owner = null
  chat = null
  defaultSender = 'anon'
}

function showScreen(next: Exclude<PhoneScreen, 'chat'>) {
  chatReloader.dispose()
  chatReloader = noop
  clearTimeout(markRetryTimer)
  chat = null
  notice = ''
  // The failed read may belong to the screen that is left, and nobody repeats it any more
  connectionLost = false
  screen = next
  if (next === 'messages') void threadsReloader.reload()
  if (next === 'contacts') void contactsReloader.reload()
  npcsReloader.dispose()
  npcsReloader = noop
  // An unfinished text keeps its sender and recipient
  if (next === 'compose' && !newMessage.text.trim() && !sendingNewMessage) newMessage = emptyNewMessage()
  if (next === 'add' || next === 'compose') {
    npcsReloader = createReloader(
      () => listTableNpcs(supabase),
      (value) => {
        npcs = value
        // The chosen NPC was deleted: the message waits for a new press, now from the anonym
        const isKnown = (id: string) => id === 'anon' || value.some((npc) => npc.id === id)
        if (!isKnown(newMessage.from)) newMessage.from = 'anon'
        if (!isKnown(defaultSender)) defaultSender = 'anon'
        connectionLost = false
      },
      reportReadError,
    )
    void npcsReloader.reload()
  }
}

function openChat(peerInfo: PhoneParty, selfInfo: PhoneParty | null = null) {
  chatReloader.dispose()
  clearTimeout(markRetryTimer)
  const self = selfInfo?.key ?? ownSide()
  const peer = peerInfo.key
  chat = { self, peer, peerInfo, selfInfo, data: null }
  screen = 'chat'
  notice = ''
  connectionLost = false
  markedMessageId = ''
  loadingOlder = false

  chatReloader = createReloader(
    () => {
      const loaded = chat?.data?.messages.length ?? 0
      // One spare page: the oldest shown message must stay in the answer when new ones arrive
      return listPhoneMessages(supabase, self, peer, loaded ? loaded + PAGE_SIZE : PAGE_SIZE)
    },
    (value) => applyConversation(value),
    (error) => {
      if (isGone(error)) showScreen('messages')
      else reportReadError(error)
    },
  )
  void chatReloader.reload()
}

function applyConversation(value: PhoneConversation) {
  if (!chat) return
  connectionLost = false
  const previous = chat.data?.messages ?? []
  const key = threadKeyOf(chat.self, chat.peer)
  const last = previous.at(-1)
  const viewing = isViewing()
  if (!viewing) {
    const incoming = value.messages.filter((message) => !message.outgoing && (!last || isLaterMessage(message, last)))
    noteIncoming(
      incoming.map((message) => message.id),
      !chat.data,
    )
  }

  let { messages, has_more } = value
  if (previous.length && !loadingOlder) {
    const shown = messages.filter((message) => !isLaterMessage(previous[0], message))
    // Empty when everything shown was deleted: older messages take its place
    if (shown.length) {
      has_more = has_more || shown.length < messages.length
      messages = shown
    }
  }
  loadingOlder = false
  chat.data = { ...value, messages, has_more }
  chat.peerInfo = value.peer
  const savedIds = new Set(messages.map((message) => message.id))
  pending = pending.filter((message) => !savedIds.has(message.id))

  // The master deleted the last message: the conversation no longer exists
  if (previous.length && !messages.length && !pending.some((message) => message.threadKey === key)) {
    showScreen('messages')
    return
  }
  markChatRead()
}

function loadOlder() {
  if (loadingOlder || !chat?.data?.has_more) return
  loadingOlder = true
  void chatReloader.reload()
}

// Only what the participant really sees: the conversation is open and the browser tab is visible
function markChatRead() {
  clearTimeout(markRetryTimer)
  if (!chat?.data || isViewing() || isViewingAsPlayer || document.visibilityState !== 'visible') return
  const last = chat.data.messages.findLast((message) => !message.outgoing)
  if (!last || last.id === markedMessageId) return
  const { self, peer } = chat
  const currentSession = session
  markedMessageId = last.id
  unread = unread.filter(
    (message) => message.self.key !== self || message.peer.key !== peer || isLaterMessage(message, last),
  )
  markPhoneThreadRead(supabase, self, peer, last).then(
    () => {
      if (currentSession === session) void unreadReloader.reload()
    },
    (error) => {
      console.error(error)
      if (currentSession !== session || markedMessageId !== last.id) return
      markedMessageId = ''
      markRetryTimer = setTimeout(markChatRead, MARK_READ_RETRY_MS)
    },
  )
}

function sendDraft() {
  if (!chat?.data || chat.data.locked) return
  const { self, peer } = chat
  const threadKey = threadKeyOf(self, peer)
  const body = (drafts[threadKey] ?? '').trim()
  if (!body) return
  const id = crypto.randomUUID()
  pending.push({
    id,
    threadKey,
    self,
    peer,
    body,
    created_at: new Date().toISOString(),
    outgoing: true,
    status: 'sending',
  })
  drafts[threadKey] = ''
  notice = ''
  queueDelivery(id, threadKey)
}

function retryMessage(id: string) {
  const message = pending.find((item) => item.id === id)
  if (!message || message.status !== 'failed') return
  message.status = 'sending'
  queueDelivery(id, message.threadKey)
}

function queueDelivery(id: string, threadKey: string) {
  const queued = (sendQueues.get(threadKey) ?? Promise.resolve()).then(() => deliverMessage(id))
  sendQueues.set(threadKey, queued)
}

async function deliverMessage(id: string) {
  const currentSession = session
  const message = pending.find((item) => item.id === id)
  if (!message) return
  const { self, peer, body, threadKey } = message
  const isOpen = () => !!chat && threadKeyOf(chat.self, chat.peer) === threadKey
  try {
    const [saved] = await sendPhoneMessage(supabase, self, [{ id, to: peer }], body)
    if (currentSession !== session) return
    pending = pending.filter((item) => item.id !== id)
    if (isOpen() && chat?.data && !chat.data.messages.some((item) => item.id === id)) {
      chat.data.messages.push({ id, body, created_at: saved.created_at, outgoing: true })
    }
  } catch (error) {
    if (currentSession !== session) return
    console.error(error)
    const { kind } = toAppError(error)
    if (kind !== 'forbidden' && kind !== 'server') {
      const failed = pending.find((item) => item.id === id)
      if (failed) failed.status = 'failed'
      return
    }
    // Refused for good: the text goes back to the draft, the re-read below shows why
    pending = pending.filter((item) => item.id !== id)
    drafts[threadKey] = [body, drafts[threadKey]].filter(Boolean).join(' ')
    if (isOpen()) notice = 'Сообщение не отправлено'
  }
  if (isOpen()) void chatReloader.reload()
  void threadsReloader.reload()
}

// self is the side chosen in the form: the anonym or an NPC
async function sendNewMessage(self: PhoneParty) {
  const { to } = newMessage
  const body = newMessage.text.trim()
  if (!body || !to || sendingNewMessage) return
  const currentSession = session
  const key = JSON.stringify([self.key, to, body])
  if (newMessageAttempt?.key !== key) {
    const ids = to === 'all' ? profiles.playerIds : [to]
    newMessageAttempt = { key, recipients: ids.map((id) => ({ id: crypto.randomUUID(), to: `player:${id}` })) }
  }
  sendingNewMessage = true
  notice = ''
  // The master may have left the form while the message was on its way
  const isFormOpen = () => owner === 'master' && screen === 'compose'
  try {
    await sendPhoneMessage(supabase, self.key, newMessageAttempt.recipients, body)
    if (currentSession !== session) return
    newMessageAttempt = null
    newMessage = emptyNewMessage()
    if (isFormOpen()) {
      const peer = contacts?.find((party) => party.key === `player:${to}`)
      if (peer) openChat(peer, self)
      else showScreen('messages')
    }
    void threadsReloader.reload()
  } catch (error) {
    console.error(error)
    if (currentSession !== session) return
    // Nothing was saved: the next try goes to those who are in the game by then
    if (isWriteRefused(toAppError(error))) newMessageAttempt = null
    if (isFormOpen()) notice = 'Сообщение не отправлено. Попробуй ещё раз.'
    void npcsReloader.reload()
  } finally {
    if (currentSession === session) sendingNewMessage = false
  }
}

// Runs an action of the master and re-reads; false when it failed
async function runAction(action: () => Promise<void>, failure: string): Promise<boolean> {
  const currentSession = session
  notice = ''
  try {
    await action()
    return true
  } catch (error) {
    console.error(error)
    if (currentSession === session) notice = failure
    return false
  } finally {
    if (currentSession === session) reloadAll()
  }
}

export const phone = {
  get isOpen() {
    return owner !== null
  },
  get owner() {
    return owner
  },
  get ownerName() {
    return ownerName
  },
  get opener() {
    return opener
  },
  get profileId() {
    return profileId
  },
  // The master looks into a player's phone
  get isViewing() {
    return isViewing()
  },
  get screen() {
    return screen
  },
  get threads() {
    return threads
  },
  get contacts() {
    return contacts
  },
  get npcs() {
    return npcs
  },
  get chat() {
    return chat
  },
  get loadingOlder() {
    return loadingOlder
  },
  get connectionLost() {
    return connectionLost
  },
  get notice() {
    return notice
  },
  get incomingCount() {
    return incomingCount
  },
  get unread() {
    return unread
  },
  // Counter of one phone: everything for the owner's own one, one NPC for the master's NPC phones
  unreadCount(phoneOwner: PhoneOwner): number {
    if (profileId !== 'master' || phoneOwner === 'master') return unread.length
    return unread.filter((message) => message.self.key === phoneOwner).length
  },
  // Unread messages of the open phone outside the open conversation
  get otherUnreadCount(): number {
    if (!owner || isViewing()) return 0
    const total = this.unreadCount(owner)
    if (!chat) return total
    const { self, peer } = chat
    return total - unread.filter((message) => message.self.key === self && message.peer.key === peer).length
  },
  get notificationVisible() {
    return owner === null && unread.some((message) => !dismissedIds.includes(message.id))
  },
  dismissNotification() {
    dismissedIds = unread.map((message) => message.id)
  },

  get draft(): string {
    return chat ? (drafts[threadKeyOf(chat.self, chat.peer)] ?? '') : ''
  },
  set draft(value: string) {
    if (chat) drafts[threadKeyOf(chat.self, chat.peer)] = value
  },
  // undefined: nobody is naming this contact
  get contactNameDraft(): string | undefined {
    return chat ? nameDrafts[threadKeyOf(chat.self, chat.peer)] : undefined
  },
  set contactNameDraft(value: string | undefined) {
    if (!chat) return
    const key = threadKeyOf(chat.self, chat.peer)
    if (value === undefined) delete nameDrafts[key]
    else nameDrafts[key] = value
  },
  get newMessage() {
    return newMessage
  },
  get sendingNewMessage() {
    return sendingNewMessage
  },
  get pendingMessages(): PendingPhoneMessage[] {
    if (!chat) return []
    const key = threadKeyOf(chat.self, chat.peer)
    const savedIds = new Set(chat.data?.messages.map((message) => message.id))
    return pending.filter((message) => message.threadKey === key && !savedIds.has(message.id))
  },

  get booksLoaded() {
    return books !== null
  },
  // Does this player see the NPC's name? Master only
  isInBook(playerId: ProfileId, npcId: string): boolean {
    return !!books?.some((entry) => entry.in_book && entry.profile_id === playerId && entry.npc_id === npcId)
  },
  // The player's own name for an NPC outside the book; empty: an unknown number. Master only
  savedName(playerId: ProfileId, npcId: string): string {
    return books?.find((entry) => entry.profile_id === playerId && entry.npc_id === npcId)?.label ?? ''
  },

  // Signals do not reach a locked smartphone: read again when it wakes up
  refresh: reloadAll,
  open: openPhone,
  close: closePhone,
  showScreen,
  openChat,
  loadOlder,
  sendDraft,
  sendNewMessage,
  retryMessage,

  deleteMessage(id: string) {
    return runAction(() => deletePhoneMessage(supabase, id), 'Не удалось удалить сообщение. Попробуй ещё раз.')
  },
  // A player's own phone. An empty name removes the contact
  async saveContact(contact: PhonePartyKey, name: string) {
    const key = chat && threadKeyOf(chat.self, chat.peer)
    const saved = await runAction(
      () => savePhoneContact(supabase, contact, name),
      'Не удалось изменить контакт. Попробуй ещё раз.',
    )
    // The conversation may have been closed by then
    if (saved && key) delete nameDrafts[key]
    return saved
  },
  setContact(playerId: string, npcId: string, inBook: boolean) {
    return runAction(
      () => setPhoneContact(supabase, playerId, npcId, inBook),
      'Не удалось изменить книжку. Попробуй ещё раз.',
    )
  },
}

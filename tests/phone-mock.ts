import type { Page, WebSocketRoute } from '@playwright/test'
import { ALL_PLAYER_IDS, OTHER_PLAYER_ID, PLAYER_ID } from './test-profiles.ts'

// In-memory phone of one participant: answers the phone RPCs and Realtime, so the tests need neither the phone
// migration nor the shared table. What the server allows is checked by supabase/tests/phone.sql.

export interface MockParty {
  key: string
  kind: 'anon' | 'player' | 'npc' | 'unknown'
  name: string
  occupation: string
  portrait_path: null
  number?: string
  real_name?: string
}

interface MockMessage {
  id: string
  body: string
  created_at: string
  outgoing: boolean
}

interface MockThread {
  self: MockParty
  peer: MockParty
  messages: MockMessage[]
  // Ids of incoming messages that are not read yet
  unread: Set<string>
  locked: string | null
}

export const party = (kind: MockParty['kind'], key: string, name = '', extra: Partial<MockParty> = {}): MockParty => ({
  key,
  kind,
  name,
  occupation: '',
  portrait_path: null,
  ...extra,
})

export const ANON = party('anon', 'anon')
export const PLAYER = party('player', `player:${PLAYER_ID}`, 'Персонаж игрока')
export const OTHER_PLAYER = party('player', `player:${OTHER_PLAYER_ID}`, 'Персонаж другого игрока')
export const NPC = { id: '11111111-1111-4111-8111-111111111111', name: 'Имя NPC', occupation: 'Сторож' }

const stats = { sleep: 5, hunger: 5, physical: 5, mental: 5 }
const now = () => new Date().toISOString()

export class PhoneMock {
  threads: MockThread[] = []
  contacts: MockParty[] = []
  books: { profile_id: string; npc_id: string; in_book: boolean; label: string }[] = []
  // Answers to send_phone_message are lost while true: 'before' the message is saved or 'after' it
  loseSend: 'before' | 'after' | null = null
  // The server refuses every message: the right to answer is gone
  refuseSend = false
  sent: { self: string; recipients: { id: string; to: string }[]; body: string }[] = []
  readCalls = 0
  private sockets = new Map<WebSocketRoute, Map<string, (payload: unknown) => void>>()
  private lastTime = Date.now() - 3_600_000

  thread(self: MockParty, peer: MockParty, locked: string | null = null): MockThread {
    let thread = this.threads.find((item) => item.self.key === self.key && item.peer.key === peer.key)
    if (!thread) {
      thread = { self, peer, messages: [], unread: new Set(), locked }
      this.threads.push(thread)
    }
    return thread
  }

  add(thread: MockThread, body: string, options: { outgoing?: boolean; unread?: boolean; at?: string } = {}): string {
    const { outgoing = false, unread = !outgoing, at } = options
    this.lastTime = at ? Date.parse(at) : Math.max(this.lastTime + 1000, Date.now())
    const message: MockMessage = {
      id: crypto.randomUUID(),
      body,
      created_at: new Date(this.lastTime).toISOString(),
      outgoing,
    }
    thread.messages.push(message)
    if (unread) thread.unread.add(message.id)
    return message.id
  }

  // What a phone_refresh update does for the page
  signal() {
    for (const channels of this.sockets.values()) for (const emit of channels.values()) emit(null)
  }

  private answer(name: string, args: Record<string, unknown>): unknown {
    const find = () => this.threads.find((item) => item.self.key === args.p_self && item.peer.key === args.p_peer)
    if (name === 'list_unread_phone_messages') {
      return this.threads
        .flatMap(({ self, peer, messages, unread }) =>
          messages.filter(({ id }) => unread.has(id)).map(({ id, created_at }) => ({ id, created_at, self, peer })),
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
    }
    if (name === 'list_phone_threads') {
      const isOwn = (key: string) => (args.p_owner === 'master' ? !key.startsWith('player:') : key === args.p_owner)
      return this.threads
        .filter((item) => item.messages.length && isOwn(item.self.key))
        .map(({ self, peer, messages, unread }) => ({ self, peer, last: messages.at(-1)!, unread: unread.size }))
        .sort((a, b) => b.last.created_at.localeCompare(a.last.created_at))
    }
    if (name === 'list_phone_contacts') return this.contacts
    if (name === 'list_phone_messages') {
      const limit = Number(args.p_limit)
      const thread = find()
      const messages = thread?.messages ?? []
      return {
        self: thread?.self ?? ANON,
        peer: thread?.peer ?? this.contacts.find((item) => item.key === args.p_peer),
        locked: thread?.locked ?? null,
        has_more: messages.length > limit,
        messages: messages.slice(-limit),
      }
    }
    if (name === 'mark_phone_thread_read') {
      this.readCalls += 1
      find()?.unread.clear()
      return null
    }
    if (name === 'set_phone_contact') {
      this.books = this.books.filter((item) => item.profile_id !== args.p_profile_id || item.npc_id !== args.p_npc_id)
      const key = `npc:${String(args.p_npc_id)}`
      this.contacts = this.contacts.filter((item) => item.key !== key)
      if (args.p_in_book) {
        this.books.push({
          profile_id: String(args.p_profile_id),
          npc_id: String(args.p_npc_id),
          in_book: true,
          label: '',
        })
        this.contacts.push(party('npc', key, NPC.name, { occupation: NPC.occupation }))
      }
      return null
    }
    if (name === 'save_phone_contact') {
      const known = this.threads.find((item) => item.peer.key === args.p_contact)!.peer
      known.name = String(args.p_label)
      this.contacts = this.contacts.filter((item) => item !== known)
      if (known.name) this.contacts.push(known)
      return null
    }
    if (name === 'delete_phone_message') {
      for (const thread of this.threads) {
        thread.messages = thread.messages.filter((item) => item.id !== args.p_id)
        thread.unread.delete(String(args.p_id))
      }
      return null
    }
    throw new Error(`Unexpected RPC ${name}`)
  }

  private send(args: Record<string, unknown>) {
    const recipients = args.p_recipients as { id: string; to: string }[]
    this.sent.push({ self: String(args.p_self), recipients, body: String(args.p_body) })
    return recipients.map(({ id, to }) => {
      const peer = this.contacts.find((item) => item.key === to) ?? party('player', to)
      const known = this.threads.find((item) => item.self.key === args.p_self && item.peer.key === to)
      const thread: MockThread = known ?? this.thread(party('anon', String(args.p_self)), peer)
      const saved = thread.messages.find((item) => item.id === id)
      if (saved) return { id, created_at: saved.created_at }
      thread.messages.push({ id, body: String(args.p_body), created_at: now(), outgoing: true })
      return { id, created_at: thread.messages.at(-1)!.created_at }
    })
  }

  async install(page: Page) {
    await page.route('**/rest/v1/phone_contacts*', (route) => route.fulfill({ json: this.books }))
    await page.route(/\/rest\/v1\/rpc\/\w*phone\w*/, (route) => {
      const name = new URL(route.request().url()).pathname.split('/').at(-1)!
      const args = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
      if (name !== 'send_phone_message') return route.fulfill({ json: this.answer(name, args) })
      if (this.loseSend === 'before') return route.abort()
      if (this.refuseSend) return route.fulfill({ status: 403, json: { code: '42501', message: 'PHONE_REPLY_CLOSED' } })
      const saved = this.send(args)
      return this.loseSend === 'after' ? route.abort() : route.fulfill({ json: saved })
    })
    await page.routeWebSocket(/\/realtime\/v1\/websocket/, (socket) => this.serveRealtime(socket))
  }

  // Phoenix protocol, both serializers: objects (1.0.0) and arrays (2.0.0)
  private serveRealtime(socket: WebSocketRoute) {
    const channels = new Map<string, (payload: unknown) => void>()
    this.sockets.set(socket, channels)
    socket.onClose(() => this.sockets.delete(socket))
    socket.onMessage((raw) => {
      if (typeof raw !== 'string') return
      const parsed = JSON.parse(raw)
      const isArray = Array.isArray(parsed)
      const { join_ref, ref, topic, event, payload } = isArray
        ? { join_ref: parsed[0], ref: parsed[1], topic: parsed[2], event: parsed[3], payload: parsed[4] }
        : parsed
      const push = (name: string, body: unknown, replyTo: string | null = null) =>
        socket.send(
          JSON.stringify(
            isArray
              ? [join_ref, replyTo, topic, name, body]
              : { join_ref, ref: replyTo, topic, event: name, payload: body },
          ),
        )
      if (event === 'phx_leave') channels.delete(topic)
      if (event !== 'phx_join') return push('phx_reply', { status: 'ok', response: {} }, ref)

      const bindings = (payload.config?.postgres_changes ?? []).map((item: object, index: number) => ({
        ...item,
        id: index + 1,
      }))
      push('phx_reply', { status: 'ok', response: { postgres_changes: bindings } }, ref)
      const phoneBinding = bindings.find((item: { table?: string }) => item.table === 'phone_refresh')
      if (!phoneBinding) return
      push('system', { status: 'ok', extension: 'postgres_changes', channel: topic, message: 'Subscribed' })
      channels.set(topic, () =>
        push('postgres_changes', {
          ids: [phoneBinding.id],
          data: {
            schema: 'public',
            table: 'phone_refresh',
            type: 'UPDATE',
            commit_timestamp: now(),
            columns: [],
            record: {},
            old_record: {},
            errors: null,
          },
        }),
      )
    })
  }
}

// An active scene for this page alone: the table answers from here, the shared one stays as it is
export async function mockActiveScene(page: Page) {
  const created_at = now()
  const scene = {
    id: 'scene-phone',
    location_id: 'location-phone',
    selected_map_id: null,
    map_hidden: false,
    title: 'Сцена 1',
    status: 'active',
    scene_line_text: '',
    created_at,
    updated_at: created_at,
    completed_at: null,
  }
  const npc = { ...NPC, ...stats, alias: '', portrait_path: null, created_at, updated_at: created_at }
  const characters = ALL_PLAYER_IDS.map((profile_id) => ({
    profile_id,
    name: [PLAYER, OTHER_PLAYER].find((item) => item.key === `player:${profile_id}`)?.name ?? `Персонаж ${profile_id}`,
    ...stats,
    alias: '',
    role: 'игрок',
    biography: '',
    portrait_path: null,
  }))
  const tables: Record<string, unknown> = {
    table_state: {
      active_scene_id: scene.id,
      active_map_id: null,
      scene_line_text: '',
      updated_at: created_at,
    },
    locations: [{ id: 'location-phone', title: 'Локация 1', created_at }],
    location_maps: [],
    scene_photos: [],
    scene_npcs: [{ npc_id: npc.id }],
    scene_npc_ambush: [],
    map_tokens: [],
    npcs: [npc],
    npc_notes: [],
    character_notes: [],
    scene_master_notes: [],
    characters,
  }
  for (const [table, json] of Object.entries(tables)) {
    await page.route(new RegExp(`/rest/v1/${table}(\\?|$)`), (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json }) : route.abort(),
    )
  }
  // The active scene is read by id, the list of ready scenes by status
  await page.route('**/rest/v1/scenes?*', (route) =>
    route.fulfill({ json: new URL(route.request().url()).searchParams.has('id') ? scene : [] }),
  )
}

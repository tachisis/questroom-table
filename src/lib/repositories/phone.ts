// The character phone (docs/phone.md). Everything goes through RPC: a player may not read the tables,
// where npc_id would reveal an unknown sender.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/database.types.ts'
import { toAppError } from '../supabase/errors.ts'

type Client = SupabaseClient<Database>

// A side of a conversation: 'anon', 'player:<id>', 'npc:<id>' (master) or 'contact:<id>' (a player's NPC)
export type PhonePartyKey = string

export interface PhoneParty {
  key: PhonePartyKey
  kind: 'anon' | 'player' | 'npc' | 'unknown'
  // Empty for the anonym and a player card without a name. Unknown sender: the name the player saved it under
  name: string
  occupation: string
  portrait_path: string | null
  // Unknown sender: four digits that tell one from another
  number?: string
  // Unknown sender, for the master looking into a player's phone: who it is
  real_name?: string
}

export interface PhoneMessage {
  id: string
  body: string
  created_at: string
  // Sent by the phone's own side
  outgoing: boolean
}

export interface PhoneThread {
  self: PhoneParty
  peer: PhoneParty
  last: PhoneMessage
  unread: number
}

export interface PhoneConversation {
  self: PhoneParty
  peer: PhoneParty
  // Why there is no input; null when writing is allowed
  locked: 'view' | 'no-messages' | 'not-in-book' | 'self' | 'archived' | null
  has_more: boolean
  // Oldest first
  messages: PhoneMessage[]
}

export interface UnreadPhoneMessage {
  id: string
  created_at: string
  self: PhoneParty
  peer: PhoneParty
}

export interface PhoneBookEntry {
  profile_id: string
  npc_id: string
  in_book: boolean
  // The player's own name for an NPC that is not in the book
  label: string
}

type MessagePlace = Pick<PhoneMessage, 'id' | 'created_at'>

// The server's order: time to the microsecond, then id. Date.parse alone drops the last three digits,
// and Postgres trims trailing zeros, so the strings cannot be compared as they are.
export function isLaterMessage(a: MessagePlace, b: MessagePlace): boolean {
  const byTime = Date.parse(a.created_at) - Date.parse(b.created_at) || microseconds(a) - microseconds(b)
  return byTime === 0 ? a.id > b.id : byTime > 0
}

function microseconds({ created_at }: MessagePlace): number {
  return Number((/\.(\d+)/.exec(created_at)?.[1] ?? '').padEnd(6, '0').slice(3, 6))
}

async function unwrap<T>(result: PromiseLike<{ data: unknown; error: unknown; status: number }>): Promise<T> {
  const { data, error, status } = await result
  if (error) throw toAppError(error, status)
  return data as T
}

export function listPhoneThreads(client: Client, owner: string): Promise<PhoneThread[]> {
  return unwrap(client.rpc('list_phone_threads', { p_owner: owner }))
}

// The newest `limit` messages
export function listPhoneMessages(
  client: Client,
  self: PhonePartyKey,
  peer: PhonePartyKey,
  limit: number,
): Promise<PhoneConversation> {
  return unwrap(client.rpc('list_phone_messages', { p_self: self, p_peer: peer, p_limit: limit }))
}

export function listPhoneContacts(client: Client, self: PhonePartyKey): Promise<PhoneParty[]> {
  return unwrap(client.rpc('list_phone_contacts', { p_self: self }))
}

export function listUnreadPhoneMessages(client: Client): Promise<UnreadPhoneMessage[]> {
  return unwrap(client.rpc('list_unread_phone_messages'))
}

// Which NPCs each player knows and how. RLS: master only.
export function listPhoneBooks(client: Client): Promise<PhoneBookEntry[]> {
  return unwrap(client.from('phone_contacts').select('profile_id, npc_id, in_book, label'))
}

// Message ids come from the client: a repeat with the same id does not make a second message
export function sendPhoneMessage(
  client: Client,
  self: PhonePartyKey,
  recipients: { id: string; to: PhonePartyKey }[],
  body: string,
): Promise<{ id: string; created_at: string }[]> {
  return unwrap(client.rpc('send_phone_message', { p_self: self, p_recipients: recipients, p_body: body }))
}

export async function markPhoneThreadRead(
  client: Client,
  self: PhonePartyKey,
  peer: PhonePartyKey,
  last: MessagePlace,
): Promise<void> {
  await unwrap(
    client.rpc('mark_phone_thread_read', {
      p_self: self,
      p_peer: peer,
      p_last_at: last.created_at,
      p_last_id: last.id,
    }),
  )
}

export async function deletePhoneMessage(client: Client, messageId: string): Promise<void> {
  await unwrap(client.rpc('delete_phone_message', { p_id: messageId }))
}

export async function setPhoneContact(client: Client, profileId: string, npcId: string, inBook: boolean) {
  await unwrap(client.rpc('set_phone_contact', { p_profile_id: profileId, p_npc_id: npcId, p_in_book: inBook }))
}

// A player's own name for an unknown number; empty: out of the contacts
export async function savePhoneContact(client: Client, contact: PhonePartyKey, label: string) {
  await unwrap(client.rpc('save_phone_contact', { p_contact: contact, p_label: label }))
}

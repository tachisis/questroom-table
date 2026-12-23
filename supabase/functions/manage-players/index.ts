// Users and passwords of players (docs/players.md, «Сервер и права»). Only Auth's admin API can create a user or
// change someone's password, and its secret key must not reach a browser. The list itself is changed by functions
// of the database, which are called here with the session of the master, so they check the role once more.
// No imports: nothing has to be downloaded to run it.

declare const Deno: {
  env: { get: (name: string) => string | undefined }
  serve: (handler: (request: Request) => Promise<Response>) => void
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
// Projects without the new API keys have only the legacy variables
const readKey = (name: string, legacyName: string): string =>
  JSON.parse(Deno.env.get(name) ?? '{}').default ?? Deno.env.get(legacyName)!
const SECRET_KEY = readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
const PUBLISHABLE_KEY = readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')

const MIN_PASSWORD_LENGTH = 12
// Auth does not take more
const MAX_PASSWORD_BYTES = 72
const BAN_DURATION = '876000h'

// `message` goes to the site as it is: a code from the database or from this file
class Refusal extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type Fields = Record<string, unknown>
type CallDatabase = (name: string, parameters: Fields) => Promise<unknown>

async function send(path: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(SUPABASE_URL + path, init)
  const text = await response.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    // An error page of the gateway: the status is enough
  }
  if (response.ok) return body
  const { error_code, message } = (body ?? {}) as { error_code?: string; message?: string }
  if (error_code === 'weak_password') throw new Refusal(400, 'PASSWORD_WEAK')
  throw new Refusal(response.status, message ?? error_code ?? 'The server refused')
}

const callAuth = (method: string, path: string, body?: Fields) =>
  send(`/auth/v1/admin/users${path}`, {
    method,
    headers: { apikey: SECRET_KEY, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })

function readText(fields: Fields, name: string): string {
  const value = fields[name]
  if (typeof value !== 'string') throw new Refusal(400, `Missing ${name}`)
  return value
}

function readPassword(fields: Fields): string {
  const password = readText(fields, 'password')
  if (password.length < MIN_PASSWORD_LENGTH) throw new Refusal(400, 'PASSWORD_SHORT')
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) throw new Refusal(400, 'PASSWORD_LONG')
  return password
}

async function findAuthUser(callDatabase: CallDatabase, id: string): Promise<string> {
  const user = await callDatabase('player_auth_user', { p_id: id })
  if (typeof user !== 'string') throw new Refusal(400, 'PLAYER_NOT_FOUND')
  return user
}

const ACTIONS: Record<string, (fields: Fields, callDatabase: CallDatabase) => Promise<Fields>> = {
  async create(fields, callDatabase) {
    const id = readText(fields, 'id')
    // The database checks the id too, but only after the user exists
    if (!/^player_[a-z0-9]{12}$/.test(id)) throw new Refusal(400, 'Unexpected player id')
    const created = await callAuth('POST', '', {
      email: `${id}@questroom.local`,
      password: readPassword(fields),
      email_confirm: true,
    })
    try {
      await callDatabase('create_player', {
        p_id: id,
        p_name: readText(fields, 'name'),
        p_after: fields.after ?? null,
        p_icon: fields.icon ?? null,
        p_icon_svg: fields.iconSvg ?? null,
      })
    } catch (error) {
      await callAuth('DELETE', `/${(created as { id: string }).id}`).catch((cause: unknown) =>
        console.error('A user without a player is left in Auth', cause),
      )
      throw error
    }
    return {}
  },

  async 'set-password'(fields, callDatabase) {
    const id = readText(fields, 'id')
    const password = readPassword(fields)
    await callAuth('PUT', `/${await findAuthUser(callDatabase, id)}`, { password })
    await callDatabase('end_player_sessions', { p_id: id })
    return {}
  },

  // The data closes first. If Auth fails after that, the same action finishes the block when repeated.
  async archive(fields, callDatabase) {
    const id = readText(fields, 'id')
    const user = await findAuthUser(callDatabase, id)
    await callDatabase('archive_player', { p_id: id })
    try {
      await callAuth('PUT', `/${user}`, { ban_duration: BAN_DURATION })
    } catch (error) {
      console.error('The player is removed but not blocked in Auth', error)
      throw new Refusal(502, 'PLAYER_NOT_BLOCKED')
    }
    return {}
  },

  async restore(fields, callDatabase) {
    const id = readText(fields, 'id')
    const user = await findAuthUser(callDatabase, id)
    await callAuth('PUT', `/${user}`, { ban_duration: 'none' })
    try {
      return { icon: await callDatabase('restore_player', { p_id: id, p_icons: fields.icons ?? [] }) }
    } catch (error) {
      // Still removed, so the block comes back
      await callAuth('PUT', `/${user}`, { ban_duration: BAN_DURATION }).catch(console.error)
      throw error
    }
  },
}

async function handle(request: Request): Promise<Fields> {
  const authorization = request.headers.get('Authorization') ?? ''
  const callDatabase: CallDatabase = (name, parameters) =>
    send(`/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(parameters),
    })
  // Before anything is done with the secret key
  if ((await callDatabase('is_master', {})) !== true) throw new Refusal(403, 'Only the master manages players')

  const fields: unknown = await request.json().catch(() => null)
  if (typeof fields !== 'object' || fields === null) throw new Refusal(400, 'Missing body')
  const action = (fields as Fields).action
  if (typeof action !== 'string' || !Object.hasOwn(ACTIONS, action)) throw new Refusal(400, 'Unknown action')
  return ACTIONS[action](fields as Fields, callDatabase)
}

Deno.serve(async (request) => {
  const headers = {
    // The role comes from the token, not from the address of the page
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': request.headers.get('Access-Control-Request-Headers') ?? '',
  }
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  try {
    return Response.json(await handle(request), { headers })
  } catch (error) {
    if (error instanceof Refusal) return Response.json({ error: error.message }, { status: error.status, headers })
    console.error(error)
    return Response.json({ error: 'Unexpected error' }, { status: 500, headers })
  }
})

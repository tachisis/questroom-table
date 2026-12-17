// Fails if the built bundle in dist/ carries a secret. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIST = 'dist'
const TEST_ENV = '.env.test.local'

// `sb_secret_` alone is a literal inside supabase-js; a real key has characters after the prefix.
// A bare `service_role` is not checked: any library may mention the role, a key is caught below as a JWT
const checks: [string, (text: string) => boolean][] = [
  ['secret key sb_secret_…', (text) => /sb_secret_[A-Za-z0-9_-]{8,}/.test(text)],
]

// A short password ('master', '1234') shows up in any minified bundle by chance
const MIN_PASSWORD_LENGTH = 8

// Test passwords exist only locally; CI has no .env.test.local and checks the patterns only
if (existsSync(TEST_ENV)) {
  process.loadEnvFile(TEST_ENV)
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith('TEST_PASSWORD_') || !value) continue
    if (value.length < MIN_PASSWORD_LENGTH)
      console.warn(`${name}: shorter than ${MIN_PASSWORD_LENGTH} characters, not checked`)
    else checks.push([name, (text) => text.includes(value)])
  }
}

// Legacy JWT keys hide the role in base64: decode every token and look at its payload
const JWT = /eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g
const isServiceRoleJwt = (payload: string) => Buffer.from(payload, 'base64url').toString().includes('service_role')

const found: string[] = []
if (!existsSync(DIST)) throw new Error(`${DIST}/ not found: run npm run build first`)
for (const file of readdirSync(DIST, { recursive: true, encoding: 'utf8' })) {
  const path = join(DIST, file)
  if (!/\.(js|html|css|json|map|txt)$/.test(path)) continue
  const text = readFileSync(path, 'utf8')
  for (const [name, check] of checks) if (check(text)) found.push(`${path}: ${name}`)
  for (const [, payload] of text.matchAll(JWT)) if (isServiceRoleJwt(payload)) found.push(`${path}: service_role JWT`)
}

if (found.length) {
  console.error(`Secrets in ${DIST}/:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`${DIST}/: no secrets found`)

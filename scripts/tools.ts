// Command-line tools of node_modules, started as `node <file>`: on Windows their names are .cmd files, which
// spawn cannot run without a shell, and a shell would break paths with spaces
import { join } from 'node:path'

const tool = (path: string) => join(import.meta.dirname, '..', 'node_modules', path)

export const SUPABASE_CLI = tool('supabase/dist/supabase.js')
export const VITE_CLI = tool('vite/bin/vite.js')
export const PLAYWRIGHT_CLI = tool('@playwright/test/cli.js')

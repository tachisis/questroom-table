// Articles about the world and the rules of the game (docs/world-and-rules.md)
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables } from '../supabase/database.types.ts'
import { removeOldAsset, replaceAsset } from './locations.ts'
import { run, unwrap } from './scene-editor.ts'

type Client = SupabaseClient<Database>
export type WorldArticle = Tables<'world_articles'>
export type RuleSection = Tables<'rule_sections'>
export type TextEntry = Pick<WorldArticle, 'title' | 'body'>

// Recently edited first. Closed articles do not reach a player at all.
export async function listWorldArticles(client: Client): Promise<WorldArticle[]> {
  return unwrap<WorldArticle[]>(
    client.from('world_articles').select('*').order('updated_at', { ascending: false }).order('id'),
  )
}

// Creates the article when id is null. Returns its id.
export async function saveWorldArticle(client: Client, id: string | null, { title, body }: TextEntry): Promise<string> {
  const values = { title: title.trim(), body }
  const table = client.from('world_articles')
  const saved = await unwrap<{ id: string }>(
    (id ? table.update(values).eq('id', id) : table.insert(values)).select('id').single(),
  )
  return saved.id
}

export async function setWorldArticleOpen(client: Client, id: string, isOpen: boolean): Promise<void> {
  await unwrap(client.from('world_articles').update({ is_open_to_players: isOpen }).eq('id', id).select('id').single())
}

// file is null to remove the picture. Resolves to false when only the cleanup of the old file failed.
export async function replaceWorldArticleImage(
  client: Client,
  id: string,
  previousPath: string | null,
  file: File | null,
): Promise<boolean> {
  return replaceAsset(client, 'world-images', `articles/${id}`, previousPath, file, async (path) => {
    await unwrap(client.from('world_articles').update({ image_path: path }).eq('id', id).select('id').single())
  })
}

export async function deleteWorldArticle(client: Client, article: WorldArticle): Promise<boolean> {
  await run(client.from('world_articles').delete().eq('id', article.id))
  return removeOldAsset(client, 'world-images', article.image_path)
}

export async function listRuleSections(client: Client): Promise<RuleSection[]> {
  return unwrap<RuleSection[]>(client.from('rule_sections').select('*').order('sort_order').order('id'))
}

// A new section goes to the end
export async function saveRuleSection(client: Client, id: string | null, { title, body }: TextEntry): Promise<string> {
  const values = { title: title.trim(), body }
  const table = client.from('rule_sections')
  const saved = await unwrap<{ id: string }>(
    (id ? table.update(values).eq('id', id) : table.insert(values)).select('id').single(),
  )
  return saved.id
}

export async function moveRuleSection(client: Client, id: string, direction: -1 | 1): Promise<void> {
  await run(client.rpc('move_rule_section', { p_section_id: id, p_direction: direction }))
}

export async function deleteRuleSection(client: Client, id: string): Promise<void> {
  await run(client.from('rule_sections').delete().eq('id', id))
}

// A character may have only an alias: then the alias stands in for the full name everywhere
export function characterDisplayName(character: { name: string; alias?: string | null }): string {
  return character.name.trim() || character.alias?.trim() || ''
}

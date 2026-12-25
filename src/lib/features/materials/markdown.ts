import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: false,
  typographer: false,
})

markdown.disable(['image', 'reference', 'code', 'lheading', 'hr'])
markdown.validateLink = (value) => {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

markdown.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  const token = tokens[index]
  token.attrSet('target', '_blank')
  token.attrSet('rel', 'noopener noreferrer')
  return self.renderToken(tokens, index, options)
}

export function renderMarkdown(source: string) {
  return markdown.render(source)
}

export function renderMarkdownExcerpt(source: string) {
  const result: string[] = []
  for (const token of markdown.parse(source, {})) {
    if (token.type === 'inline') {
      for (const child of token.children ?? []) {
        if (child.type === 'text' || child.type === 'code_inline' || child.type === 'html_inline')
          result.push(child.content)
        else if (child.type === 'softbreak' || child.type === 'hardbreak') result.push(' ')
      }
      result.push(' ')
    } else if (token.type === 'code_block' || token.type === 'fence' || token.type === 'html_block') {
      result.push(token.content, ' ')
    }
  }
  return result.join('').replace(/\s+/g, ' ').trim()
}

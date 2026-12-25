import { expect, test } from '@playwright/test'
import { renderMarkdown, renderMarkdownExcerpt } from '../src/lib/features/materials/markdown.ts'

test('Markdown supports links and code nested inside emphasis without losing text', () => {
  const html = renderMarkdown(
    '**[ссылка](https://example.test/?a=1&b=2)** и _`код`_ и **`[ссылка](https://example.test)`**',
  )

  expect(html).toContain(
    '<strong><a href="https://example.test/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">ссылка</a></strong>',
  )
  expect(html).toContain('<em><code>код</code></em>')
  expect(html).toContain('<strong><code>[ссылка](https://example.test)</code></strong>')
})

test('Markdown preserves ordered list starts, interruptions, and underscore blanks', () => {
  const html = renderMarkdown(
    '3. первый пункт\n\nПояснение\n\n4. второй пункт\n\n door_code_7\n\n____\n   ____\n```text\n____\n```',
  )

  expect(html).toContain('<ol start="3">')
  expect(html).toContain('<ol start="4">')
  expect(html).toContain('door_code_7')
  expect(html).toContain('<p>____<br>\n____</p>')
  expect(html).toContain('<pre><code class="language-text">____\n</code></pre>')
})

test('Markdown keeps dialogue labels and ordinary indented or underlined text', () => {
  const html = renderMarkdown('[Голос]: Беги!\n    обычная строка\nЗаголовок из текста\n---')

  expect(html).toContain('[Голос]: Беги!')
  expect(html).toContain('обычная строка')
  expect(html).toContain('Заголовок из текста')
  expect(html).toContain('---')
  expect(html).not.toContain('<pre>')
  expect(html).not.toContain('<h2>Заголовок из текста</h2>')
})

test('Markdown escapes HTML, blocks unsafe links, and does not render images', () => {
  const html = renderMarkdown(
    '<script>alert(1)</script> [опасно](javascript:alert(1)) ![картинка](https://example.test/picture.png)',
  )

  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  expect(html).not.toContain('href="javascript:')
  expect(html).not.toContain('<img')

  const unsupported = renderMarkdown('[ftp](ftp://example.test) [relative](/rules)')
  expect(unsupported).not.toContain('href="ftp:')
  expect(unsupported).not.toContain('href="/rules"')
})

test('Markdown turns one source newline into one line break', () => {
  expect(renderMarkdown('Строка 1\nСтрока 2')).toBe('<p>Строка 1<br>\nСтрока 2</p>\n')
})

test('Markdown excerpts contain readable text without formatting marks', () => {
  expect(renderMarkdownExcerpt('# **Письмо**\n\n- Важное _слово_\n- [Ссылка](https://example.test/?a=1&b=2)')).toBe(
    'Письмо Важное слово Ссылка',
  )
})

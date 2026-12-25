<script lang="ts">
  import { renderMarkdown } from './markdown.ts'

  let { text, class: className = '', testId }: { text: string; class?: string; testId?: string } = $props()
  const html = $derived(renderMarkdown(text))
</script>

<div class="markdown-text {className}" data-testid={testId}>{@html html}</div>

<style>
  .markdown-text {
    color: var(--text);
    overflow-wrap: anywhere;
    text-wrap: pretty;

    :global(p) {
      margin: 0 0 0.8em;
    }

    :global(p:last-child) {
      margin-bottom: 0;
    }

    :global(h1),
    :global(h2),
    :global(h3),
    :global(h4),
    :global(h5),
    :global(h6) {
      margin: 1.15em 0 0.45em;
      color: var(--text-title);
      font: 500 1em/1.3 var(--font-display);
    }

    :global(h1) {
      font-size: 1.6em;
    }

    :global(h2) {
      font-size: 1.4em;
    }

    :global(h3) {
      font-size: 1.25em;
    }

    :global(h4) {
      font-size: 1.15em;
    }

    :global(h5) {
      font-size: 1.05em;
    }

    :global(h1:first-child),
    :global(h2:first-child),
    :global(h3:first-child),
    :global(h4:first-child),
    :global(h5:first-child),
    :global(h6:first-child) {
      margin-top: 0;
    }

    :global(ul),
    :global(ol) {
      margin: 0 0 0.8em;
      padding-left: 1.5em;
    }

    :global(blockquote) {
      margin: 0 0 0.8em;
      padding-left: 1em;
      border-left: 2px solid var(--cyan);
      color: var(--text-2);
    }

    :global(table) {
      width: 100%;
      margin: 1em 0;
      border-collapse: collapse;
      color: var(--text);
      font: 400 14px/1.5 var(--font-text);
      table-layout: auto;
    }

    :global(th),
    :global(td) {
      padding: 8px 12px;
      border: 1px solid var(--line);
      overflow-wrap: anywhere;
      text-align: left;
      vertical-align: top;
    }

    :global(th) {
      background: color-mix(in srgb, var(--cyan) 12%, var(--surface-input));
      color: var(--text-title);
      font: 500 12px/1.4 var(--font-mono);
    }

    :global(pre) {
      margin: 0 0 0.8em;
      padding: 12px;
      overflow-x: auto;
      background: var(--surface-input);
      white-space: pre;
    }

    :global(code) {
      font-family: var(--font-mono);
    }

    :global(:not(pre) > code) {
      padding: 0.1em 0.3em;
      background: var(--surface-input);
    }

    :global(a) {
      color: var(--cyan);
      text-decoration: underline;
      text-underline-offset: 0.15em;
    }
  }
</style>

<script lang="ts">
  // The rules as one page with a table of contents: in «Материалы» and over the table
  import type { Snippet } from 'svelte'
  import type { RuleSection } from '../../repositories/world.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import MarkdownText from './MarkdownText.svelte'

  interface Props {
    sections: RuleSection[]
    // The master's buttons next to a heading
    actions?: Snippet<[RuleSection, number]>
    // What replaces the text of the section that is being edited
    editedId?: string | null
    editor?: Snippet
    // After the last section: the form of a new one
    ending?: Snippet
  }
  let { sections, actions, editedId = null, editor, ending }: Props = $props()

  let page = $state<HTMLElement>()
  let currentId = $state<string | null>(null)
  const highlightedId = $derived(sections.some(({ id }) => id === currentId) ? currentId : sections[0]?.id)

  // Links with #… would change the address of the site, which is the open section of the menu
  function scrollToSection(id: string) {
    currentId = id
    const target = page?.querySelector<HTMLElement>(`[data-section-id="${id}"]`)
    target?.scrollIntoView({ block: 'start' })
    target?.querySelector('h2')?.focus({ preventScroll: true })
  }

  // The last heading that has reached the top of the page
  function followScroll() {
    if (!page) return
    const top = page.getBoundingClientRect().top + 24
    const passed = [...page.querySelectorAll<HTMLElement>('[data-section-id]')].filter(
      (section) => section.getBoundingClientRect().top <= top,
    )
    const isAtEnd = page.scrollTop + page.clientHeight >= page.scrollHeight - 1
    // Short last sections never reach the top: the one chosen in the contents stays highlighted
    if (!isAtEnd) currentId = passed.at(-1)?.dataset.sectionId ?? null
  }
</script>

<div class="rules-text" data-testid="rules-text">
  <nav aria-label="Оглавление правил">
    <FieldLabel as="p">Оглавление</FieldLabel>
    <ol>
      {#each sections as section (section.id)}
        <li>
          <button
            type="button"
            class:is-current={section.id === highlightedId}
            aria-current={section.id === highlightedId ? 'true' : undefined}
            data-testid="rules-contents-item"
            onclick={() => scrollToSection(section.id)}
          >
            {section.title}
          </button>
        </li>
      {/each}
    </ol>
  </nav>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="rules-text-page" role="region" aria-label="Правила" tabindex="0" bind:this={page} onscroll={followScroll}>
    {#each sections as section, index (section.id)}
      <section data-testid="rules-section" data-section-id={section.id}>
        {#if editor && section.id === editedId}
          {@render editor()}
        {:else}
          <header>
            <h2 tabindex="-1">{section.title}</h2>
            {@render actions?.(section, index)}
          </header>
          {#if section.body}<MarkdownText text={section.body} class="rules-section-body" />{/if}
        {/if}
      </section>
    {/each}
    {@render ending?.()}
  </div>
</div>

<style>
  .rules-text {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 24px;

    nav {
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      overflow: hidden auto;
      scrollbar-color: var(--line) transparent;
      scrollbar-width: thin;
    }

    ol {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li button {
      width: 100%;
      min-height: 44px;
      padding: 8px 12px;
      border: 0;
      background: none;
      box-shadow: inset 2px 0 0 var(--line);
      color: var(--text-2);
      cursor: pointer;
      font: 400 13px/1.3 var(--font-text);
      overflow-wrap: anywhere;
      text-align: left;
      transition: color 0.2s;
    }

    li button.is-current {
      box-shadow: inset 2px 0 0 var(--red);
      color: var(--text-strong);
    }

    li button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: -2px;
    }
  }

  .rules-text-page {
    position: relative;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 32px;
    padding-right: 16px;
    overflow: hidden auto;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;

    > :global(*) {
      flex: none;
      width: 100%;
      max-width: 760px;
    }

    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      min-height: 32px;
    }

    h2 {
      min-width: 0;
      margin: 0;
      color: var(--text-title);
      font: 500 22px/1.2 var(--font-display);
      letter-spacing: 0.08em;
      outline: none;
      overflow-wrap: anywhere;
      text-transform: uppercase;
    }

    :global(.rules-section-body) {
      margin: 12px 0 0;
      font: 400 15px/1.6 var(--font-text);
    }
  }

  .rules-text-page:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 4px;
  }

  /* A smartphone: the contents stand above the text */
  :global(.is-compact) {
    .rules-text {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      gap: 12px;

      nav {
        max-height: 30cqh;
      }
    }
  }

  @media (hover: hover) {
    .rules-text {
      li button:hover {
        color: var(--text-strong);
      }
    }
  }
</style>

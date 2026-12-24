<script lang="ts" module>
  // One location or article as the lists show it
  export interface MaterialsItem {
    id: string
    title: string
    // The picture, null when there is none or it is not loaded yet
    url: string | null
    // The beginning of the text, for a card without a picture
    excerpt?: string
    // Whether players see it: the eye
    isOpen: boolean
    // The master sees that no player has it. Without it, a closed one is concealed.
    isConcealed?: boolean
    // Who sees it, whose it is: badges on the card, one line in the list
    tags?: string[]
    // The player has not opened it yet
    isNew?: boolean
    // What the eye tells and does, when it is not a plain switch
    eye?: { label: string; title: string; busy: boolean }
  }

  export const isConcealed = (item: MaterialsItem) => item.isConcealed ?? !item.isOpen
  export const tagsOf = (item: MaterialsItem) => [...(item.isNew ? ['Новое'] : []), ...(item.tags ?? [])]
</script>

<script lang="ts">
  // The list next to an open location or article: a small picture, the title and, for the master, the eye
  import type { Snippet } from 'svelte'
  import Icon, { type IconName } from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'

  interface Props {
    title: string
    addLabel: string
    items: MaterialsItem[]
    selectedId: string | null
    // Stands in for a missing picture
    emptyIcon: IconName
    isMaster: boolean
    isSaving: (id: string) => boolean
    onselect: (id: string) => void
    onaccess: (item: MaterialsItem) => void
    onadd: () => void
    // Stands under a row: the choice of players that its eye opens
    row?: Snippet<[MaterialsItem]>
  }
  let { title, addLabel, items, selectedId, emptyIcon, isMaster, isSaving, onselect, onaccess, onadd, row }: Props =
    $props()
  const uid = $props.id()

  // The list has just replaced the cards: the opened one must be in sight
  const showSelected = (node: HTMLElement) => node.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' })
</script>

<aside class="materials-pane materials-list" aria-labelledby="{uid}-title" data-testid="materials-list">
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <h2 class="materials-title" id="{uid}-title">{title}</h2>
    {#if isMaster}
      <IconButton icon="plus" label={addLabel} data-testid="materials-list-add" onclick={onadd} />
    {/if}
  </header>
  <ul class="materials-list-items" {@attach showSelected}>
    {#each items as item (item.id)}
      <li
        class="materials-list-item"
        class:is-selected={item.id === selectedId}
        class:is-concealed={isMaster && isConcealed(item)}
        data-testid="materials-list-item"
        data-item-id={item.id}
        data-open={item.isOpen}
      >
        <button
          class="materials-list-open"
          type="button"
          aria-pressed={item.id === selectedId}
          data-testid="materials-list-open"
          onclick={() => onselect(item.id)}
        >
          <span class="materials-list-picture">
            {#if item.url}<img src={item.url} alt="" />{:else}<Icon name={emptyIcon} />{/if}
          </span>
          <span class="materials-list-text">
            <span class="materials-list-name">{item.title}</span>
            {#if tagsOf(item).length}
              <span class="materials-list-note" class:is-new={item.isNew} data-testid="materials-list-note">
                {tagsOf(item).join(' · ')}
              </span>
            {/if}
          </span>
        </button>
        {#if isMaster}
          <IconButton
            icon={item.isOpen ? 'eye' : 'eye-off'}
            tone="plain"
            lit={item.isOpen}
            label="{item.eye?.label ?? (item.isOpen ? 'Скрыть от игроков' : 'Открыть игрокам')}: {item.title}"
            title={item.eye?.title ??
              (item.isOpen ? 'Открыта игрокам. Нажми, чтобы скрыть' : 'Скрыта от игроков. Нажми, чтобы открыть')}
            aria-disabled={item.eye?.busy ?? isSaving(item.id)}
            data-testid="materials-list-access"
            onclick={() => onaccess(item)}
          />
        {/if}
        {@render row?.(item)}
      </li>
    {/each}
  </ul>
</aside>

<style>
  .materials-list-items {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0 -8px;
    padding: 4px;
    overflow: hidden auto;
    list-style: none;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .materials-list-item {
    flex: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    padding-right: 6px;
    color: var(--text-2);
    transition:
      background 0.2s,
      color 0.2s;
  }

  .materials-list-open {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 8px;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    text-align: left;
  }

  .materials-list-open:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }

  .materials-list-picture {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    background: var(--surface-tile);
    color: var(--text-muted);

    img {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    :global(.icon) {
      width: 24px;
      height: 24px;
      stroke-width: 1.5;
    }
  }

  .materials-list-picture::after {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    content: '';
  }

  .materials-list-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .materials-list-note {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--text-muted);
    font: 400 12px/1.35 var(--font-text);
    overflow-wrap: anywhere;
  }

  .materials-list-note.is-new {
    color: var(--cyan-text);
  }

  .materials-list-name {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font: 500 14px/1.35 var(--font-text);
    overflow-wrap: anywhere;
  }

  .materials-list-item.is-concealed {
    img {
      opacity: 0.5;
      filter: grayscale(0.7);
    }
  }

  .materials-list-item.is-selected {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red);
    color: var(--text-strong);
  }

  @media (hover: hover) {
    .materials-list-item:hover:not(.is-selected) {
      background: color-mix(in srgb, var(--surface-disabled) 80%, transparent);
      color: var(--text-strong);
    }
  }
</style>

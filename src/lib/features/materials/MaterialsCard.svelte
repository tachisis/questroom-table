<script lang="ts">
  // Card of a location or an article: a picture, or the beginning of the text, with the title at the bottom
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from '../../ui/Icon.svelte'

  type Props = {
    title: string
    url?: string | null
    // Shown when there is no picture
    excerpt?: string
    // Shown when there is no text either
    emptyIcon?: IconName
    // The master sees that players do not have it
    concealed?: boolean
    // Who sees it, whose it is
    tags?: string[]
    isNew?: boolean
  } & Omit<HTMLButtonAttributes, 'class' | 'title'>

  let {
    title,
    url = null,
    excerpt = '',
    emptyIcon = 'place',
    concealed = false,
    tags = [],
    isNew = false,
    ...rest
  }: Props = $props()
  const badgeCount = $derived(tags.length + Number(concealed) + Number(isNew))
</script>

<button
  class="materials-card"
  class:has-excerpt={!url && !!excerpt}
  class:is-concealed={concealed}
  data-badges={badgeCount || undefined}
  type="button"
  {...rest}
>
  {#if url}
    <img src={url} alt="" />
  {:else if excerpt}
    <span class="materials-card-excerpt"><span>{excerpt}</span></span>
  {:else}
    <span class="materials-card-empty"><Icon name={emptyIcon} /></span>
  {/if}
  <span class="materials-card-title">{title}</span>
  {#if badgeCount}
    <span class="materials-card-tags">
      {#if concealed}<span class="materials-card-tag"><Icon name="eye-off" />Скрыта от игроков</span>{/if}
      {#if isNew}<span class="materials-card-tag is-new" data-testid="materials-card-new">Новое</span>{/if}
      {#each tags as tag (tag)}<span class="materials-card-tag" data-testid="materials-card-tag">
          <span>{tag}</span>
        </span>{/each}
    </span>
  {/if}
</button>

<style>
  .materials-card {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: var(--bg);
    color: var(--text);
    cursor: pointer;
    text-align: left;
    transition: box-shadow 0.2s;

    img {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .materials-card::after {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    content: '';
    transition: box-shadow 0.2s;
  }

  .materials-card:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 3px;
  }

  .materials-card-empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: repeating-linear-gradient(135deg, var(--bg) 0 6px, var(--surface-disabled) 6px 12px);
    color: var(--text-muted);

    :global(.icon) {
      width: 36px;
      height: 36px;
      margin-bottom: 24px;
      stroke-width: 1.4;
    }
  }

  .materials-card-excerpt {
    position: absolute;
    inset: 0;
    overflow: hidden;
    padding: 16px 16px 0;
    background: var(--surface-tile);
    color: var(--text-2);
    font: 400 13px/1.45 var(--font-text);

    > span {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 5;
      line-clamp: 5;
      white-space: pre-line;
    }
  }

  /* The text ends above the title instead of going under it */
  .materials-card.has-excerpt {
    display: flex;
    flex-direction: column;
    background: var(--surface-tile);

    .materials-card-excerpt {
      position: relative;
      flex: 1;
      min-height: 0;
      background: none;
      mask-image: linear-gradient(var(--bg) calc(100% - 8px), transparent);
    }

    .materials-card-title {
      position: relative;
      padding-top: 12px;
      background: none;
      box-shadow: inset 0 1px 0 var(--line);
    }
  }

  .materials-card.is-concealed {
    img {
      opacity: 0.5;
      filter: grayscale(0.7);
    }

    .materials-card-excerpt {
      color: var(--text-muted);
    }
  }

  /* The text starts under the badges */
  .materials-card[data-badges] {
    .materials-card-excerpt {
      padding-top: 44px;
    }
  }

  .materials-card:is([data-badges='2'], [data-badges='3'], [data-badges='4']) {
    .materials-card-excerpt {
      padding-top: 72px;
    }
  }

  .materials-card-title {
    position: absolute;
    inset: auto 0 0;
    padding: 40px 16px 14px;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 90%, transparent) 70%);
    color: var(--text-strong);
    font: 500 18px/1.2 var(--font-display);
    letter-spacing: 0.06em;
    overflow-wrap: anywhere;
    text-transform: uppercase;
  }

  .materials-card-tags {
    position: absolute;
    inset: 8px 8px auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .materials-card-tag {
    max-width: 100%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;

    > span {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :global(.icon) {
      width: 12px;
      height: 12px;
    }
  }

  .materials-card-tag.is-new {
    background: var(--cyan);
    color: var(--bg);
  }

  @media (hover: hover) {
    .materials-card:hover {
      box-shadow: 0 0 18px color-mix(in srgb, var(--cyan) 25%, transparent);
    }

    .materials-card:hover::after {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }
</style>

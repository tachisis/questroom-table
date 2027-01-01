<!--
@component
Catalog card of a character: portrait, name, alias, role and type. The whole card is one button. `name` is the full name or, without it, the alias; `alias` is shown separately only next to a full name.

**Use for:** a grid of characters.

**Not for:** only the picture (CharacterPortrait); a name in a row of tags (Pill).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import CharacterPortrait from './CharacterPortrait.svelte'
  import Icon from './Icon.svelte'

  type Props = {
    name: string
    alias?: string | null
    role?: string | null
    kind: 'npc' | 'player'
    dead?: boolean
    /** An NPC the players do not see yet: only the master gets such cards */
    concealed?: boolean
    selected?: boolean
    portraitUrl?: string | null
  } & Omit<HTMLButtonAttributes, 'class'>

  let {
    name,
    alias,
    role,
    kind,
    dead = false,
    concealed = false,
    selected = false,
    portraitUrl,
    ...rest
  }: Props = $props()
</script>

<button class="character-card" class:is-selected={selected} class:is-concealed={concealed} type="button" {...rest}>
  <CharacterPortrait url={portraitUrl} alt={name} {dead} shape="card" />
  <span class="character-card-body">
    <strong class="character-card-name">{name}</strong>
    {#if alias}<span class="character-card-alias">{alias}</span>{/if}
    {#if role}<span class="character-card-role">{role}</span>{/if}
    <small class="character-card-kind">
      {kind === 'npc' ? 'NPC' : 'Игрок'}
      {#if concealed}<i
          class="character-card-concealed"
          data-testid="character-concealed-mark"
          role="img"
          aria-label="Скрыт от игроков"
          title="Скрыт от игроков"
        >
          <Icon name="eye-off" />
        </i>{/if}
      {#if dead}<i
          class="character-card-dead"
          data-testid="character-dead-mark"
          role="img"
          aria-label="Мёртв"
          title="Мёртв"
        >
          <Icon name="cross" />
        </i>{/if}
    </small>
  </span>
</button>

<style>
  .character-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
    border: 0;
    border-radius: var(--radius-m);
    overflow: hidden;
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 20%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: inherit;
    text-align: left;
    transition:
      box-shadow 0.2s,
      transform 0.2s;

    :global(.character-portrait) {
      border-radius: 0;
    }
  }

  .character-card:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .character-card.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 18px color-mix(in srgb, var(--red-glow) 40%, transparent);
  }

  .character-card.is-concealed {
    :global(.character-portrait) {
      opacity: 0.45;
    }
  }

  .character-card-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px;
    overflow-wrap: anywhere;
  }

  .character-card-name {
    color: var(--text-strong);
    font: 500 16px/1.2 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .character-card-alias {
    color: var(--cyan-text);
  }

  .character-card-role {
    color: var(--text-2);
  }

  .character-card-kind {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: auto;
    padding-top: 8px;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    i {
      display: flex;
    }

    .character-card-dead {
      margin-left: auto;
      color: var(--red-text);
    }

    :global(.icon) {
      stroke-width: 2;
    }
  }

  @media (hover: hover) {
    .character-card:hover:not(.is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 18px color-mix(in srgb, var(--cyan) 25%, transparent);
      transform: translateY(-2px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .character-card {
      transition: none;
    }
  }
</style>

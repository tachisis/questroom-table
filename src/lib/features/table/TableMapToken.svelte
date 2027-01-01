<!--
@component
Round token of a character or an NPC with the name under it. The parent places it by the centre of the circle.

**Use for:** the map of the table and its «Не на карте» tray (`compact`).

**Not for:** a person in a list or a form (Pill, CharacterPortrait).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon from '../../ui/Icon.svelte'

  type Props = {
    name: string
    kind: 'player' | 'npc'
    portraitUrl?: string | null
    own?: boolean
    /** An NPC the master has not opened yet */
    unknown?: boolean
    /** Only the master sees such a token */
    ambush?: boolean
    selected?: boolean
    /** In the tray: smaller and without the name */
    compact?: boolean
  } & Omit<HTMLButtonAttributes, 'class' | 'name'>

  let {
    name,
    kind,
    portraitUrl = null,
    own = false,
    unknown = false,
    ambush = false,
    selected = false,
    compact = false,
    ...rest
  }: Props = $props()
</script>

<button
  type="button"
  class="map-token"
  class:is-own={own}
  class:is-unknown={unknown}
  class:is-ambush={ambush}
  class:is-selected={selected}
  class:is-compact={compact}
  data-kind={kind}
  data-ambush={ambush}
  {...rest}
>
  <span class="map-token-portrait" aria-hidden="true">
    {#if portraitUrl}
      <img src={portraitUrl} alt="" draggable="false" />
    {:else if kind === 'npc'}
      <Icon name="person" />
    {:else}
      {name.slice(0, 1)}
    {/if}
  </span>
  {#if ambush}<span class="map-token-mask" aria-hidden="true"><Icon name="mask" /></span>{/if}
  {#if !compact}<span class="map-token-name" aria-hidden="true">{name}</span>{/if}
</button>

<style>
  .map-token {
    --token-ring: var(--cyan);

    position: relative;
    width: 44px;
    height: 44px;
    flex: none;
    display: block;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text);
    cursor: default;
    touch-action: none;
    user-select: none;
  }

  .map-token[data-kind='npc'] {
    --token-ring: var(--red-mid);
  }

  .map-token.is-compact {
    width: 36px;
    height: 36px;
  }

  .map-token-portrait {
    width: 100%;
    height: 100%;
    display: grid;
    overflow: hidden;
    place-items: center;
    border: 2px solid var(--token-ring);
    border-radius: 50%;
    background: var(--surface-disabled);
    box-shadow: 0 2px 8px var(--shadow-depth);
    font: 500 18px/1 var(--font-display);
    text-transform: uppercase;

    img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      object-position: 50% 15%;
    }

    :global(.icon) {
      width: 22px;
      height: 22px;
    }
  }

  .map-token.is-unknown {
    .map-token-portrait {
      border-style: dashed;
    }
  }

  .map-token.is-own {
    .map-token-portrait {
      border-color: var(--cyan-light);
      box-shadow: 0 0 12px color-mix(in srgb, var(--cyan) 70%, transparent);
    }
  }

  .map-token.is-ambush {
    .map-token-portrait {
      opacity: 0.55;
    }
  }

  .map-token.is-selected {
    .map-token-portrait {
      box-shadow:
        0 0 0 3px var(--bg),
        0 0 0 5px var(--text-strong);
    }
  }

  .map-token-mask {
    position: absolute;
    top: -4px;
    right: -6px;
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--red-deep);
    color: var(--text-strong);

    :global(.icon) {
      width: 14px;
      height: 14px;
    }
  }

  .map-token-name {
    position: absolute;
    top: calc(100% + 3px);
    left: 50%;
    max-width: 104px;
    overflow: hidden;
    padding: 3px 6px;
    background: color-mix(in srgb, var(--bg) 85%, transparent);
    font: 500 11px/1.2 var(--font-text);
    pointer-events: none;
    text-overflow: ellipsis;
    transform: translateX(-50%);
    white-space: nowrap;
  }

  .map-token:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 3px;
  }
</style>

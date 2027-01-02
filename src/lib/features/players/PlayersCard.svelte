<script lang="ts">
  // Card of a player: the portrait of the character or the icon, the name, and whether the player is on the site.
  // «Глазами игрока» stands on it as a button of its own
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import type { Player } from '../../repositories/players.ts'
  import IconButton from '../../ui/IconButton.svelte'
  import ProfileIcon from '../../ui/ProfileIcon.svelte'

  type Props = {
    player: Player
    portraitUrl?: string | null
    online?: boolean
    selected?: boolean
    onview: () => void
  } & Omit<HTMLButtonAttributes, 'class'>

  let { player, portraitUrl = null, online = false, selected = false, onview, ...rest }: Props = $props()
</script>

<div class="players-card-place">
  <button class="players-card" class:is-selected={selected} type="button" aria-pressed={selected} {...rest}>
    {#if portraitUrl}
      <img src={portraitUrl} alt="" />
      <span class="players-card-icon"><ProfileIcon icon={player.icon} svg={player.iconSvg} /></span>
    {:else}
      <span class="players-card-blank"><ProfileIcon icon={player.icon} svg={player.iconSvg} /></span>
    {/if}
    <span class="players-card-status" class:is-online={online}>{online ? 'В сети' : 'Не в сети'}</span>
    <span class="players-card-title">
      {player.name}
      <span class="players-card-character">{player.characterName || 'Карточка не заполнена'}</span>
    </span>
  </button>
  <span class="players-card-view">
    <IconButton icon="glasses" label="Глазами игрока: {player.name}" data-testid="players-view-as" onclick={onview} />
  </span>
</div>

<style>
  .players-card-place {
    position: relative;
  }

  .players-card-view {
    position: absolute;
    right: 12px;
    bottom: 12px;
  }

  .players-card {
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
      object-position: 50% 18%;
    }
  }

  .players-card::after {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    content: '';
    transition: box-shadow 0.2s;
  }

  .players-card:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 3px;
  }

  .players-card.is-selected {
    box-shadow: 0 0 18px color-mix(in srgb, var(--red-glow) 40%, transparent);
  }

  .players-card.is-selected::after {
    box-shadow: inset 0 0 0 2px var(--red);
  }

  .players-card-blank {
    position: absolute;
    inset: 0 0 36px;
    display: grid;
    place-items: center;
    color: var(--text-muted);

    :global(.profile-icon),
    :global(.icon) {
      width: 56px;
      height: 56px;
    }
  }

  .players-card-icon {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--bg) 90%, transparent);

    :global(.profile-icon),
    :global(.icon) {
      width: 20px;
      height: 20px;
    }
  }

  .players-card-status {
    position: absolute;
    top: 8px;
    left: 8px;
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
  }

  .players-card-status::before {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--text-faint);
    content: '';
  }

  .players-card-status.is-online::before {
    background: var(--cyan);
    box-shadow: 0 0 6px var(--cyan);
  }

  .players-card-title {
    position: absolute;
    inset: auto 0 0;
    padding: 40px 56px 14px 16px;
    background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 90%, transparent) 70%);
    color: var(--text-strong);
    font: 500 18px/1.2 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .players-card-character {
    display: block;
    overflow: hidden;
    margin-top: 6px;
    color: var(--text-2);
    font: 400 13px/1.3 var(--font-text);
    letter-spacing: 0;
    text-overflow: ellipsis;
    text-transform: none;
    white-space: nowrap;
  }

  @media (hover: hover) {
    .players-card:hover:not(.is-selected) {
      box-shadow: 0 0 18px color-mix(in srgb, var(--cyan) 25%, transparent);
    }

    .players-card:hover:not(.is-selected)::after {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }
</style>

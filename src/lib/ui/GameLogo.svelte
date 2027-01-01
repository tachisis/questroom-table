<!--
@component
Name of the game in a neon frame.

**Use for:** the logo of the login screen (default) and of the header (`variant="header"`).

**Not for:** any other heading (BlockTitle).
-->

<script lang="ts">
  import { GAME } from '../../game/game.ts'
  import CornerFrame from './CornerFrame.svelte'

  let { variant = 'default' }: { variant?: 'default' | 'header' } = $props()
</script>

<div class="game-logo" class:is-header={variant === 'header'}>
  <span class="game-logo-frame">
    {#if variant === 'header'}
      <CornerFrame size={10} thickness={2} glow={3} />
      <span class="game-logo-text">{GAME.name}</span>
    {:else}
      <CornerFrame size={22} thickness={4} glow={6} flicker />
      <h1 class="game-logo-text">{GAME.name}</h1>
    {/if}
  </span>
</div>

<style>
  .game-logo {
    position: absolute;
    top: 36px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 4;
  }

  .game-logo-frame {
    position: relative;
    display: inline-block;
    padding: 14px 36px;
  }

  .game-logo-text {
    margin: 0;
    padding-left: 0.1em;
    font: 600 76px/1 var(--font-display);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-strong);
  }

  .game-logo.is-header {
    position: static;
    z-index: auto;
    transform: none;

    .game-logo-frame {
      padding: 4px 10px;
    }

    .game-logo-text {
      font-size: 28px;
    }
  }
</style>

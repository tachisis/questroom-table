<script lang="ts">
  let { variant = 'default' }: { variant?: 'default' | 'header' } = $props()
</script>

<div class="game-logo" class:is-header={variant === 'header'}>
  <span class="game-logo-frame">
    <span class="game-logo-corner top-left" aria-hidden="true"></span>
    <span class="game-logo-corner top-right" aria-hidden="true"></span>
    <span class="game-logo-corner bottom-left" aria-hidden="true"></span>
    <span class="game-logo-corner bottom-right" aria-hidden="true"></span>
    {#if variant === 'header'}
      <span class="game-logo-text">Квеструм</span>
    {:else}
      <h1 class="game-logo-text">Квеструм</h1>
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

  .game-logo-corner {
    position: absolute;
    width: 22px;
    height: 22px;
    border: 0 solid var(--red);
    filter: drop-shadow(0 0 6px var(--red));
    animation: logo-corner-flicker 7s linear infinite;
    pointer-events: none;
  }

  .game-logo-corner.top-left {
    top: 0;
    left: 0;
    border-top-width: 4px;
    border-left-width: 4px;
  }

  .game-logo-corner.top-right {
    top: 0;
    right: 0;
    border-top-width: 4px;
    border-right-width: 4px;
  }

  .game-logo-corner.bottom-left {
    bottom: 0;
    left: 0;
    border-bottom-width: 4px;
    border-left-width: 4px;
  }

  .game-logo-corner.bottom-right {
    right: 0;
    bottom: 0;
    border-right-width: 4px;
    border-bottom-width: 4px;
  }

  @keyframes logo-corner-flicker {
    0%,
    30%,
    32.5%,
    34%,
    71%,
    73%,
    100% {
      opacity: 1;
    }
    31%,
    33% {
      opacity: 0.25;
    }
    72% {
      opacity: 0.35;
    }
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
  }

  .game-logo.is-header .game-logo-frame {
    padding: 7px 12px;
  }

  .game-logo.is-header .game-logo-corner {
    width: 14px;
    height: 14px;
    animation: none;
  }

  .game-logo.is-header .game-logo-corner.top-left {
    border-top-width: 2px;
    border-left-width: 2px;
  }

  .game-logo.is-header .game-logo-corner.top-right {
    border-top-width: 2px;
    border-right-width: 2px;
  }

  .game-logo.is-header .game-logo-corner.bottom-left {
    border-bottom-width: 2px;
    border-left-width: 2px;
  }

  .game-logo.is-header .game-logo-corner.bottom-right {
    border-right-width: 2px;
    border-bottom-width: 2px;
  }

  .game-logo.is-header .game-logo-text {
    font-size: 22px;
  }
</style>

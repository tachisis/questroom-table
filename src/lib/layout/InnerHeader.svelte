<!--
@component
Header of the inner pages: menu, profile and «Выйти».

**Use for:** only inside InnerLayout.

**Not for:** a heading inside a section (BlockTitle).
-->

<script lang="ts">
  import { GAME } from '../../game/game.ts'
  import GameLogo from '../ui/GameLogo.svelte'
  import Icon from '../ui/Icon.svelte'
  import SecondaryButton from '../ui/SecondaryButton.svelte'

  interface Props {
    profileName?: string
    isMaster?: boolean
    activeRoute: string
    onlogout: () => void
  }

  let { profileName, isMaster = false, activeRoute, onlogout }: Props = $props()
  const menuItems = [
    { label: 'Игровой стол', route: 'table', href: '#/table' },
    { label: 'Материалы', route: 'materials', href: '#/materials' },
    { label: 'Персонажи', route: 'characters', href: '#/characters' },
  ]
  const masterItems = [
    { label: 'Редактор сцен', route: 'scene-editor', href: '#/scene-editor' },
    { label: 'Игроки', route: 'players', href: '#/players' },
  ]
</script>

<header class="table-header" data-testid="inner-header">
  <a class="table-header-logo" href="#/table" aria-label="{GAME.name} — на игровой стол">
    <GameLogo variant="header" />
  </a>
  <nav class="table-header-nav" aria-label="Основная навигация">
    {#each menuItems as item}
      <a
        class:is-active={item.route === activeRoute}
        aria-current={item.route === activeRoute ? 'page' : undefined}
        href={item.href}
        data-testid={'header-' + item.route + '-link'}
      >
        {item.label}
      </a>
    {/each}
    {#if isMaster}
      {#each masterItems as item}
        <a
          class:is-active={item.route === activeRoute}
          aria-current={item.route === activeRoute ? 'page' : undefined}
          href={item.href}
          data-testid={'header-' + item.route + '-link'}
        >
          {item.label}<span class="table-header-lock"><Icon name="lock" /></span>
        </a>
      {/each}
    {/if}
  </nav>
  <div class="table-header-account">
    {#if profileName}
      <span class="table-header-profile" class:is-master={isMaster} data-testid="header-profile">
        <b aria-hidden="true"></b>{profileName}
      </span>
    {/if}
    <SecondaryButton data-testid="logout-button" onclick={onlogout}>
      <Icon name="logout" />Выйти
    </SecondaryButton>
  </div>
</header>

<style>
  .table-header {
    position: absolute;
    z-index: 4;
    inset: 0 0 auto;
    height: 64px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 24px;
    padding: 0 16px;
    background: linear-gradient(color-mix(in srgb, var(--bg) 90%, transparent), transparent);
  }

  .table-header-logo {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    text-decoration: none;

    &:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 4px;
    }
  }

  .table-header-nav {
    justify-self: center;
    display: flex;
    gap: clamp(14px, 3vw, 40px);

    a {
      position: relative;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 14px 0;
      color: var(--text);
      font: 500 13px/1 var(--font-mono);
      letter-spacing: 0.16em;
      text-decoration: none;
      text-shadow: 0 0 6px var(--bg);
      text-transform: uppercase;
      white-space: nowrap;
    }

    /* thin red underline grows in on hover and stays under the active item */
    a::after {
      position: absolute;
      right: 100%;
      bottom: 8px;
      left: 0;
      height: 1px;
      background: var(--red-mid);
      content: '';
      transition: right 0.3s;
    }

    a.is-active {
      color: var(--text-title);
    }

    a.is-active::after {
      right: 0;
    }

    a:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 4px;
    }
  }

  .table-header-lock {
    display: inline-flex;
    color: var(--text-muted);

    :global(.icon) {
      width: 12px;
      height: 12px;
    }
  }

  .table-header-account {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .table-header-profile {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-2);
    font: 500 13px/1 var(--font-text);
    white-space: nowrap;

    b {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--cyan);
      box-shadow: 0 0 6px var(--cyan);
    }

    &.is-master b {
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .table-header-nav {
      a::after {
        transition: none;
      }
    }
  }

  @media (hover: hover) {
    .table-header-nav {
      a:hover::after {
        right: 0;
      }
    }
  }
</style>

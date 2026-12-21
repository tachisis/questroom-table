<script lang="ts">
  import GameLogo from '../ui/GameLogo.svelte'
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
</script>

<header class="table-header" data-testid="inner-header">
  <a class="table-header-logo" href="#/table" aria-label="Квеструм — на игровой стол">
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
      <a
        class:is-active={activeRoute === 'scene-editor'}
        aria-current={activeRoute === 'scene-editor' ? 'page' : undefined}
        href="#/scene-editor"
        data-testid="header-scene-editor-link"
      >
        Редактор сцен<svg class="table-header-lock" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2"></rect>
          <path d="M8 11V8a4 4 0 0 1 8 0v3"></path>
        </svg>
      </a>
    {/if}
  </nav>
  <div class="table-header-account">
    {#if profileName}
      <span class="table-header-profile" class:is-master={isMaster} data-testid="header-profile">
        <b aria-hidden="true"></b>{profileName}
      </span>
    {/if}
    <SecondaryButton data-testid="logout-button" onclick={onlogout}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"></path>
        <path d="M10 16l-4-4 4-4M6 12h10"></path>
      </svg>Выйти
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
    width: 12px;
    height: 12px;
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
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

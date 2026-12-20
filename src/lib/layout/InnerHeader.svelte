<script lang="ts" module>
  // Quick link to the table with a dot that lights up while a scene is running (scene editor page)
  export interface TableLink {
    live: boolean
    title: string
  }
</script>

<script lang="ts">
  import GameLogo from '../ui/GameLogo.svelte'
  import SecondaryButton from '../ui/SecondaryButton.svelte'

  interface Props {
    profileName?: string
    isMaster?: boolean
    activeRoute: string
    tableLink?: TableLink
    onlogout: () => void
  }

  let { profileName, isMaster = false, activeRoute, tableLink, onlogout }: Props = $props()
  const menuItems = [
    { label: 'Игровой стол', route: 'table', href: '#/table' },
    { label: 'Материалы', route: 'materials', href: '#/materials' },
    { label: 'Персонажи', route: 'characters', href: '#/characters' },
  ]
</script>

<header class="table-header">
  <a class="table-header-logo" href="#/table" aria-label="Квеструм — на игровой стол">
    <GameLogo variant="header" />
  </a>
  <nav class="table-header-nav" aria-label="Основная навигация">
    {#each menuItems as item}
      <a
        class:is-active={item.route === activeRoute}
        aria-current={item.route === activeRoute ? 'page' : undefined}
        href={item.href}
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
        Редактор сцен
      </a>
    {/if}
  </nav>
  <div class="table-header-account">
    {#if tableLink}
      <SecondaryButton
        href="#/table"
        data-testid="header-table-link"
        data-live={tableLink.live}
        title={tableLink.title}
        aria-label="На игровой стол. {tableLink.title}"
      >
        <b class="table-header-live-dot" class:is-live={tableLink.live} aria-hidden="true"></b>На стол
      </SecondaryButton>
    {/if}
    <span class:is-master={isMaster} class="status-dot" aria-hidden="true"></span>
    {#if profileName}<span class="profile-name">{profileName}</span>{/if}
    <button class="logout-button" data-testid="logout-button" onclick={onlogout}>Выйти</button>
  </div>
</header>

<style>
  .table-header {
    position: absolute;
    z-index: 4;
    inset: 0 0 auto;
    height: 64px;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 0 24px;
    border-bottom: 1px solid color-mix(in srgb, var(--cyan) 24%, transparent);
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(12px);

    a:focus-visible {
      outline: 2px solid var(--text-strong);
      outline-offset: 3px;
    }
  }

  .table-header-logo {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    text-decoration: none;
  }

  .table-header-nav,
  .table-header-account {
    display: flex;
    align-items: center;
  }

  .table-header-nav {
    height: 100%;
    gap: 28px;

    a {
      position: relative;
      display: inline-flex;
      height: 100%;
      align-items: center;
      color: var(--text-muted);
      font: 500 12px/1 var(--font-mono);
      letter-spacing: 0.08em;
      text-decoration: none;
      text-transform: uppercase;
      transition: color 0.2s;
    }

    a.is-active {
      color: var(--text-strong);
    }

    a.is-active::after {
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: 2px;
      background: var(--red);
      box-shadow: 0 0 10px color-mix(in srgb, var(--red) 65%, transparent);
      content: '';
    }
  }

  .table-header-account {
    justify-self: end;
    gap: 12px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--cyan);
    box-shadow: 0 0 10px color-mix(in srgb, var(--cyan) 70%, transparent);
  }

  .status-dot.is-master {
    background: var(--red);
    box-shadow: 0 0 10px color-mix(in srgb, var(--red) 70%, transparent);
  }

  .table-header-live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--line);
  }

  .table-header-live-dot.is-live {
    background: var(--red);
    box-shadow: 0 0 6px var(--red);
  }

  .profile-name {
    color: var(--text-2);
    font: 500 13px/1 var(--font-text);
  }

  .logout-button {
    min-height: 36px;
    margin-left: 8px;
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface-input);
    color: var(--text-2);
    cursor: pointer;
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    transition:
      border-color 0.2s,
      color 0.2s;
  }

  .logout-button:focus-visible {
    outline: 2px solid var(--text-strong);
    outline-offset: 3px;
  }

  @media (hover: hover) {
    .table-header-nav {
      a:hover {
        color: var(--text-strong);
      }
    }

    .logout-button:hover {
      border-color: var(--cyan-deep);
      color: var(--text-strong);
    }
  }
</style>

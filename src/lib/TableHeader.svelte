<script>
  let { profileName = 'Игрок', isMaster = false, onlogout } = $props()
  const menuItems = [
    { label: 'Игровой стол', active: true },
    { label: 'Материалы', active: false },
    { label: 'Персонажи', active: false },
  ]
</script>

<header class="table-header">
  <a class="table-header-logo" href="/questroom-table/" aria-label="Квеструм — на главный экран">
    <span class="logo-mark" aria-hidden="true">Q</span>
    <span>КВЕСТРУМ</span>
  </a>
  <nav class="table-header-nav" aria-label="Основная навигация">
    {#each menuItems as item}
      <a class:is-active={item.active} aria-current={item.active ? 'page' : undefined} href="#">{item.label}</a>
    {/each}
    {#if isMaster}
      <a href="#">Редактор сцен</a>
    {/if}
  </nav>
  <div class="table-header-account">
    <span class:is-master={isMaster} class="status-dot" aria-hidden="true"></span>
    <span class="profile-name">{profileName}</span>
    <button class="logout-button" onclick={onlogout}>Выйти</button>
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
  }

  .table-header-logo {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    width: fit-content;
    color: var(--text-title);
    font: 600 18px/1 var(--font-display);
    letter-spacing: 0.12em;
    text-decoration: none;
  }

  .logo-mark {
    display: grid;
    width: 32px;
    height: 32px;
    place-items: center;
    border: 1px solid var(--red-deep);
    border-radius: var(--radius-s);
    color: var(--red-text);
    font: 500 22px/1 var(--font-display);
  }

  .table-header-nav,
  .table-header-account {
    display: flex;
    align-items: center;
  }

  .table-header-nav {
    height: 100%;
    gap: 28px;
  }

  .table-header-nav a {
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

  .table-header-nav a:hover,
  .table-header-nav a.is-active {
    color: var(--text-strong);
  }

  .table-header-nav a.is-active::after {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 2px;
    background: var(--red);
    box-shadow: 0 0 10px color-mix(in srgb, var(--red) 65%, transparent);
    content: '';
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

  .logout-button:hover {
    border-color: var(--cyan-deep);
    color: var(--text-strong);
  }

  .logout-button:focus-visible,
  .table-header a:focus-visible {
    outline: 2px solid var(--text-strong);
    outline-offset: 3px;
  }
</style>

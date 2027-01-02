<!--
@component
Stroke icons on a 24 × 24 grid. Size, stroke width and color come from the parent: the defaults sit in `:where()`, so a parent rule such as `.secondary-button svg` wins over them.

**Use for:** every icon of the interface. A new one is added to `ICON_PATHS`, not drawn inline. One icon means one action: `eye` shows or hides for the players, `glasses` opens the site as a player sees it.

**Not for:** the icon of a participant (ProfileIcon).
-->

<script lang="ts" module>
  export const ICON_PATHS = {
    plus: 'M12 5v14M5 12h14',
    more: 'M5 12v.01M12 12v.01M19 12v.01',
    minus: 'M5 12h14',
    search: 'M20 20l-4.5-4.5M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0z',
    chevron: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
    left: 'M15 6l-6 6 6 6',
    right: 'M9 6l6 6-6 6',
    swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
    'arrow-right': 'M5 12h14M13 6l6 6-6 6',
    close: 'M6 6l12 12M18 6L6 18',
    'close-small': 'M7 7l10 10M17 7L7 17',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    lock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'eye-off':
      'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.7 3.4M6.6 7.6C4.3 9.2 3 12 3 12s3.5 6 9 6c1.5 0 2.8-.4 4-1',
    glasses:
      'M10 14.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM21 14.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM10 14c1.2-.9 2.8-.9 4 0M3 14l2-7.5h2M21 14l-2-7.5h-2',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    sync: 'M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5',
    retry: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    restore: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5',
    undo: 'M9 5L4 10l5 5M4 10h10a5.5 5.5 0 0 1 0 11h-3',
    redo: 'M15 5l5 5-5 5M20 10H10a5.5 5.5 0 0 0 0 11h3',
    cursor: 'M6 3.5l13 8-5.7 1.6L10.5 19z',
    clock: 'M12 7.5V12l3 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z',
    info: 'M12 11v5.5M12 7.5v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    alert: 'M12 7.5v5.5M12 16.5v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    spinner: 'M12 3a9 9 0 1 1-9 9',
    pencil: 'M5 19h4L19 9l-4-4L5 15z',
    edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
    person: 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5',
    cross: 'M12 3v18M7 8h10',
    copy: 'M9 8.5h9.5a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1zM16 8.5V4a1 1 0 0 0-1-1H5.5a1 1 0 0 0-1 1v10.5a1 1 0 0 0 1 1H8',
    play: 'M8 5.5v13l10.5-6.5z',
    stop: 'M7.5 6h9A1.5 1.5 0 0 1 18 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 16.5v-9A1.5 1.5 0 0 1 7.5 6z',
    send: 'M4 12l16-8-6 16-2.5-6.5z',
    phone:
      'M9 2.5h6a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5V5A2.5 2.5 0 0 1 9 2.5zM10.5 18.5h3',
    message: 'M4 5h16v11H10l-4.5 3.5V16H4z',
    d20: 'M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9zM12 2.5L7 10h10zM7 10l-3.5 6.5M17 10l3.5 6.5M7 10l5 11.5 5-11.5',
    log: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h8M8 12.5h8M8 16h5',
    sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    logout: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10',
    mask: 'M3 8c3-1.6 6-1.2 9 0 3-1.2 6-1.6 9 0 .2 5-2.3 8.5-5.5 8.5-1.6 0-2.7-1-3.5-2.2-.8 1.2-1.9 2.2-3.5 2.2C5.3 16.5 2.8 13 3 8zM7 11.2h2.5M14.5 11.2H17',
    target: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM12 12v.01',
    backpack: 'M6 10a6 6 0 0 1 12 0v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9.5 4.4V3h5v1.4M9 14h6v7M9 14v7M9.5 9.5h5',
    document: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
    place: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    question: 'M8.5 9a3.5 3.5 0 1 1 5.4 2.9c-1.2.8-1.9 1.5-1.9 2.9M12 18.5v.5',
    code: 'M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14',
    fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    screen:
      'M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4zM8.5 21h7M12 17v4M6 8.5V7h1.5M18 8.5V7h-1.5M6 12.5V14h1.5M18 12.5V14h-1.5',
  } as const

  export type IconName = keyof typeof ICON_PATHS
</script>

<script lang="ts">
  // filled: solid shape without a stroke (play, stop)
  let { name, filled = false }: { name: IconName; filled?: boolean } = $props()
</script>

<svg class="icon" class:is-filled={filled} viewBox="0 0 24 24" aria-hidden="true">
  <path d={ICON_PATHS[name]}></path>
</svg>

<style>
  :where(.icon) {
    flex: none;
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .icon.is-filled {
    fill: currentColor;
    stroke: none;
  }
</style>

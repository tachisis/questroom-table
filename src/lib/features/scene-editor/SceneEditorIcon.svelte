<script lang="ts" module>
  // Stroke icons of the scene editor, 24 × 24 grid; size and color come from the parent's CSS
  const PATHS = {
    plus: 'M12 5v14M5 12h14',
    search: 'M20 20l-4.5-4.5M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0z',
    chevron: 'M6 9l6 6 6-6',
    left: 'M15 6l-6 6 6 6',
    right: 'M9 6l6 6-6 6',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    lock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'eye-off':
      'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.7 3.4M6.6 7.6C4.3 9.2 3 12 3 12s3.5 6 9 6c1.5 0 2.8-.4 4-1',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    sync: 'M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5',
    clock: 'M12 7.5V12l3 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z',
    info: 'M12 11v5.5M12 7.5v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    alert: 'M12 7.5v5.5M12 16.5v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    spinner: 'M12 3a9 9 0 1 1-9 9',
    pencil: 'M5 19h4L19 9l-4-4L5 15z',
    person: 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5',
    play: 'M8 5.5v13l10.5-6.5z',
    restore: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5',
  } as const

  export type SceneEditorIconName = keyof typeof PATHS
</script>

<script lang="ts">
  let { name, filled = false }: { name: SceneEditorIconName; filled?: boolean } = $props()
</script>

<svg class="scene-editor-icon" class:is-filled={filled} viewBox="0 0 24 24" aria-hidden="true">
  <path d={PATHS[name]}></path>
</svg>

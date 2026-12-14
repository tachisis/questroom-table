<script module>
  import { defineMeta } from '@storybook/svelte'
  import DialogPanel from './DialogPanel.svelte'
  import SceneLayout from './SceneLayout.svelte'

  // Below 1280 × 720 the scene shows the small-window stub instead of its content
  const { Story } = defineMeta({
    title: 'Компоненты/SceneLayout',
    component: SceneLayout,
    render: template,
    parameters: { layout: 'fullscreen' },
  })
</script>

{#snippet template()}
  <SceneLayout>
    <DialogPanel>
      <h2 class="dialog-title">Содержимое экрана</h2>
      <p class="dialog-text">Сцена: фон с эффектами, логотип, бегущая строка. Экран кладёт сюда свою панель.</p>
    </DialogPanel>
  </SceneLayout>
{/snippet}

<Story name="Сцена" />

<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../../.storybook/StoryFrame.svelte'
  import SceneEditorDropTile from './SceneEditorDropTile.svelte'
  import './scene-editor.css'

  const { Story } = defineMeta({
    title: 'Редактор сцен/SceneEditorDropTile',
    component: SceneEditorDropTile,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: {
      label: 'Добавить фото',
      hint: 'перетащи сюда · до 50 КБ',
      testId: 'scene-editor-photo-upload',
      multiple: true,
      disabled: false,
      busy: false,
      wide: false,
      onFiles: () => {},
      onRejected: () => {},
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof SceneEditorDropTile>)}
  <div style="width: 156px; height: 100px; display: grid">
    <SceneEditorDropTile {...args} />
  </div>
{/snippet}

<Story name="Фото" />
<Story name="Загрузка" args={{ busy: true }} />
<Story name="Недоступна" args={{ disabled: true, hint: 'после сохранения сцены' }} />

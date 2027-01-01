<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ImageDropTile from './ImageDropTile.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ImageDropTile',
    id: 'components-imagedroptile',
    component: ImageDropTile,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: {
      label: 'Добавить фото',
      hint: 'перетащи сюда · до 50 КБ',
      testId: 'scene-editor-photo-upload',
      multiple: true,
      disabled: false,
      busy: false,
      shape: 'photo',
      onFiles: () => {},
      onRejected: () => {},
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof ImageDropTile>)}
  <div style="width: {args.shape === 'row' ? 420 : args.shape === 'button' ? 210 : 156}px; display: grid">
    <ImageDropTile {...args} />
  </div>
{/snippet}

<Story name="Фото" />
<Story name="Загрузка" args={{ busy: true }} />
<Story name="Недоступна" args={{ disabled: true, hint: 'после сохранения сцены' }} />
<Story name="Строка" args={{ shape: 'row', label: 'Загрузить карту', hint: 'новая карта скрыта от игроков' }} />
<Story name="Кнопка" args={{ shape: 'button', label: 'Загрузить карту', hint: undefined }} />
<Story name="SVG" args={{ shape: 'row', format: 'svg', label: 'Загрузить свою', hint: 'SVG, до 10 КБ' }} />

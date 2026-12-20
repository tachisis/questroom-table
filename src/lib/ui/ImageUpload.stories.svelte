<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ImageUpload from './ImageUpload.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ImageUpload',
    component: ImageUpload,
    decorators: [() => ({ Component: StoryFrame })],
    args: { label: 'Добавить изображение', helperText: 'JPG, PNG или WebP', onFileSelect: () => {} },
  })
</script>

<Story
  name="Загрузка карты"
  args={{ label: 'Добавить изображение карты', helperText: 'JPG, PNG или WebP · до 70 КБ', aspectRatio: '16 / 9' }}
/>
<Story
  name="Портрет"
  args={{ label: 'Портрет NPC', helperText: 'JPG, PNG или WebP · до 50 КБ', aspectRatio: '64 / 84' }}
/>
<Story
  name="Недоступен"
  args={{ label: 'Добавить фотографию', helperText: 'JPG, PNG или WebP · до 50 КБ', disabled: true }}
/>

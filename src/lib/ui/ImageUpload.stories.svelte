<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ImageUpload from './ImageUpload.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ImageUpload',
    id: 'components-imageupload',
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
<Story name="Без подписи" args={{ label: 'Фото', helperText: undefined, aspectRatio: '3 / 4', width: '140px' }} />
<Story
  name="С картинкой"
  args={{
    label: 'Фото',
    helperText: undefined,
    aspectRatio: '3 / 4',
    width: '140px',
    hasImage: true,
    onRemove: () => {},
  }}
/>
<Story
  name="Недоступен"
  args={{ label: 'Добавить фотографию', helperText: 'JPG, PNG или WebP · до 50 КБ', disabled: true }}
/>
<Story
  name="Ошибка"
  args={{ label: 'Добавить фотографию', errorMessage: 'Не удалось загрузить изображение. Попробуй ещё раз.' }}
/>

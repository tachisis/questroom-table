<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import SavedMark from './SavedMark.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/SavedMark',
    id: 'components-savedmark',
    component: SavedMark,
    decorators: [() => ({ Component: StoryFrame })],
    args: { visible: true },
  })
</script>

<Story name="Сохранено" />
<Story name="Ждёт отправки" args={{ visible: false, waiting: true }} />
<Story name="Скрыта" args={{ visible: false }} />

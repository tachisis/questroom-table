<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import SaveButton from './SaveButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/SaveButton',
    id: 'components-savebutton',
    component: SaveButton,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { state: { control: 'inline-radio', options: ['idle', 'dirty', 'saving', 'saved', 'error'] } },
    args: { state: 'dirty', onsave: () => {} },
  })
</script>

<Story name="Есть что сохранить" />
<Story name="Нечего сохранять" args={{ state: 'idle' }} />
<Story name="Сохранение" args={{ state: 'saving' }} />
<Story name="Сохранено" args={{ state: 'saved' }} />
<Story name="Ошибка" args={{ state: 'error' }} />
<Story name="Новая запись" args={{ primary: true }} />

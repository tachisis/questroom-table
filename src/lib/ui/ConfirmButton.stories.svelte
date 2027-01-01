<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ConfirmButton from './ConfirmButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ConfirmButton',
    id: 'components-confirmbutton',
    component: ConfirmButton,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { tone: { control: 'inline-radio', options: ['default', 'danger'] } },
    args: { label: 'Удалить', question: 'Точно удалить?', tone: 'danger', disabled: false, onconfirm: () => {} },
  })
</script>

<Story name="Удаление" />
<Story name="Обычная" args={{ label: 'Убрать', question: 'Точно убрать?', tone: 'default' }} />
<Story name="Неактивна" args={{ disabled: true }} />

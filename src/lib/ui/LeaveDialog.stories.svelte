<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import LeaveDialog from './LeaveDialog.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/LeaveDialog',
    id: 'components-leavedialog',
    component: LeaveDialog,
    decorators: [() => ({ Component: StoryFrame })],
    args: { text: 'Тексты в форме изменились. Сохранить их?', onsave: () => {}, ondiscard: () => {}, onstay: () => {} },
  })
</script>

<Story name="Обычное" />
<Story
  name="Со списком изменений"
  args={{ text: 'Сохранить правки, прежде чем уйти из редактора?', changes: ['Название', 'Заметки мастера'] }}
/>
<Story
  name="Не сохранилось"
  args={{ text: 'Последнее сохранение не прошло. Сохранить ещё раз или отменить правки?', error: true }}
/>
<Story name="Сохраняется" args={{ saving: true }} />

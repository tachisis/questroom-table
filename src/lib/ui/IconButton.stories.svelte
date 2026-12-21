<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import IconButton from './IconButton.svelte'
  import { ICON_PATHS } from './Icon.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/IconButton',
    component: IconButton,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { icon: { control: 'select', options: Object.keys(ICON_PATHS) } },
    args: { icon: 'close', label: 'Закрыть', disabled: false },
  })
</script>

<Story name="Закрыть" />
<Story name="Редактировать" args={{ icon: 'edit', label: 'Редактировать досье' }} />
<Story name="Неактивна" args={{ icon: 'edit', label: 'Редактировать досье', disabled: true }} />

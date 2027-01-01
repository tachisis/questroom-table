<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import StepButton from './StepButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/StepButton',
    id: 'components-stepbutton',
    component: StepButton,
    decorators: [() => ({ Component: StoryFrame })],
    args: { delta: 1, label: 'Увеличить' },
  })
</script>

<Story name="Плюс" />
<Story name="Минус" args={{ delta: -1, label: 'Уменьшить' }} />
<Story name="Широкая, для нескольких" args={{ size: 'wide' }} />
<Story name="Неактивна" args={{ disabled: true }} />

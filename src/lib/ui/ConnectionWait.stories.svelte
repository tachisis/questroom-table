<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ConnectionWait from './ConnectionWait.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ConnectionWait',
    id: 'components-connectionwait',
    component: ConnectionWait,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Ждём сеть" />

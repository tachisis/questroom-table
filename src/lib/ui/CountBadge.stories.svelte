<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CountBadge from './CountBadge.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CountBadge',
    id: 'components-countbadge',
    component: CountBadge,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Счётчик" args={{ count: 3 }} />
<Story name="Больше 99" args={{ count: 120 }} />

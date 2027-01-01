<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import NewsTicker from './NewsTicker.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/NewsTicker',
    id: 'components-newsticker',
    component: NewsTicker,
    decorators: [() => ({ Component: StoryFrame })],
    parameters: { layout: 'fullscreen' },
  })
</script>

<Story name="Бегущая строка" />

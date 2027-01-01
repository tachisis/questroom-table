<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CornerLoader from './CornerLoader.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CornerLoader',
    id: 'components-cornerloader',
    component: CornerLoader,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
  })
</script>

{#snippet template()}
  <CornerLoader>Загружаем локации…</CornerLoader>
{/snippet}

<Story name="Загрузка списка" />

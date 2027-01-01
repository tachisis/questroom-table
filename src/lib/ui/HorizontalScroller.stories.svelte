<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import HorizontalScroller from './HorizontalScroller.svelte'
  import Pill from './Pill.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/HorizontalScroller',
    id: 'components-horizontalscroller',
    component: HorizontalScroller,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

{#snippet row(count: number)}
  <div style="width: 320px">
    <HorizontalScroller>
      <div style="display: flex; gap: 8px">
        {#each { length: count }, index (index)}<Pill>Имя NPC {index + 1}</Pill>{/each}
      </div>
    </HorizontalScroller>
  </div>
{/snippet}

<Story name="Есть что прокрутить">
  {#snippet template()}{@render row(8)}{/snippet}
</Story>
<Story name="Всё помещается">
  {#snippet template()}{@render row(2)}{/snippet}
</Story>

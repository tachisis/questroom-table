<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import BlockTitle from './BlockTitle.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/BlockTitle',
    id: 'components-blocktitle',
    component: BlockTitle,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Заголовок">
  {#snippet template()}
    <BlockTitle>Результат броска</BlockTitle>
  {/snippet}
</Story>
<Story name="С выделением">
  {#snippet template()}
    <BlockTitle>Заметки · <b>Игрок 1</b></BlockTitle>
  {/snippet}
</Story>
<Story name="Длинный обрезается">
  {#snippet template()}
    <div style="width: 220px">
      <BlockTitle>Сцена с очень длинным названием</BlockTitle>
    </div>
  {/snippet}
</Story>
<Story name="Длинный переносится">
  {#snippet template()}
    <div style="width: 220px">
      <BlockTitle wrap>Сцена с очень длинным названием</BlockTitle>
    </div>
  {/snippet}
</Story>

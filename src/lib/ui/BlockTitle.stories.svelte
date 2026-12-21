<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import BlockTitle from './BlockTitle.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/BlockTitle',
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
    <BlockTitle>Заметки · <b>Коля</b></BlockTitle>
  {/snippet}
</Story>
<Story name="Длинный обрезается">
  {#snippet template()}
    <div style="width: 220px">
      <BlockTitle>Испытание Вадима в комнате страха</BlockTitle>
    </div>
  {/snippet}
</Story>

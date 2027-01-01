<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ConnectionStrip from './ConnectionStrip.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/ConnectionStrip',
    id: 'components-connectionstrip',
    component: ConnectionStrip,
    decorators: [() => ({ Component: StoryFrame })],
    args: { text: 'Читать можно, а сохранить получится, когда связь вернётся.' },
  })
</script>

<Story name="Под шапкой" />
<Story name="Не помещается, целиком в подсказке">
  {#snippet template(args)}
    <div style="width: 360px"><ConnectionStrip {...args} /></div>
  {/snippet}
</Story>
<Story name="На смартфоне" args={{ wrap: true }}>
  {#snippet template(args)}
    <div style="width: 360px"><ConnectionStrip {...args} /></div>
  {/snippet}
</Story>

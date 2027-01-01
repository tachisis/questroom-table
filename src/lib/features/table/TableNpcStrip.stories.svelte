<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../../.storybook/StoryFrame.svelte'
  import TableNpcStrip from './TableNpcStrip.svelte'

  const { Story } = defineMeta({
    title: 'Стол/TableNpcStrip',
    id: 'table-tablenpcstrip',
    component: TableNpcStrip,
    decorators: [() => ({ Component: StoryFrame })],
    args: {
      npcs: [
        { id: '1', name: 'Имя NPC', portrait_path: null, revealed: true },
        { id: '2', name: '', portrait_path: null, revealed: false },
      ],
      isMaster: false,
      assets: { url: () => null },
      onleaveambush: () => {},
      onreveal: () => {},
    },
  })
</script>

<Story name="Игрок" />
<Story
  name="Мастер"
  args={{
    isMaster: true,
    npcs: [
      { id: '1', name: 'Имя NPC', portrait_path: null, revealed: true },
      { id: '2', name: 'Длинное имя второго NPC', portrait_path: null, revealed: false },
      { id: '3', name: 'NPC в засаде', portrait_path: null, revealed: false, ambush: true },
    ],
  }}
/>

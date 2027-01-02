<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import ViewAsPicker from './ViewAsPicker.svelte'

  const { Story } = defineMeta({
    title: 'Раскладка/ViewAsPicker',
    id: 'layout-viewaspicker',
    component: ViewAsPicker,
    args: {
      players: [
        { id: 'player_1', name: 'Игрок 1' },
        { id: 'player_2', name: 'Игрок 2' },
        { id: 'player_3', name: 'Игрок 3' },
      ],
      onselect: () => {},
    },
  })
</script>

<Story name="Обычный" />

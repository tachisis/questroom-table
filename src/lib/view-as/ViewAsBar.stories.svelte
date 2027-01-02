<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import WideStoryFrame from '../../../.storybook/WideStoryFrame.svelte'
  import ViewAsBar from './ViewAsBar.svelte'

  const { Story } = defineMeta({
    title: 'Раскладка/ViewAsBar',
    id: 'layout-viewasbar',
    component: ViewAsBar,
    decorators: [() => ({ Component: WideStoryFrame })],
    parameters: { layout: 'fullscreen' },
    args: {
      players: [
        { id: 'player_1', name: 'Игрок 1' },
        { id: 'player_2', name: 'Игрок 2' },
      ],
      playerId: 'player_1',
      onselect: () => {},
      onclose: () => {},
    },
  })
</script>

<Story name="Обычная" />

<Story name="Сцена из редактора" args={{ isPreview: true }} />

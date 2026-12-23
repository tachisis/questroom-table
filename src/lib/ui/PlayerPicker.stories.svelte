<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import PlayerPicker from './PlayerPicker.svelte'

  const crowd = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `player_${n}`, name: `Игрок ${n}` }))
  const players = crowd.slice(0, 4)

  const { Story } = defineMeta({
    title: 'Компоненты/PlayerPicker',
    component: PlayerPicker,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Все" args={{ players, excluded: [] }} />
<Story name="Часть" args={{ players, excluded: ['player_2', 'player_3'] }} />
<Story name="Никто" args={{ players, excluded: players.map(({ id }) => id) }} />
<Story name="Восемь игроков" args={{ players: crowd, excluded: ['player_5'] }} />

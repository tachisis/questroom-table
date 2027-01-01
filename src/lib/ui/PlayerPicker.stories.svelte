<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import PlayerPicker from './PlayerPicker.svelte'

  const crowd = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `player_${n}`, name: `Игрок ${n}` }))
  const players = crowd.slice(0, 4)
  const idsOf = (list: typeof crowd) => list.map(({ id }) => id)

  const { Story } = defineMeta({
    title: 'Компоненты/PlayerPicker',
    id: 'components-playerpicker',
    component: PlayerPicker,
    decorators: [() => ({ Component: StoryFrame })],
    args: { players, title: 'Кому', chosen: [], onchange: () => {} },
  })
</script>

<Story name="Все" args={{ chosen: idsOf(players) }} />
<Story name="Часть" args={{ chosen: ['player_1', 'player_4'] }} />
<Story name="Никто" />
<Story name="Один" args={{ single: true, chosen: ['player_2'] }} />
<Story name="Один или никто" args={{ single: true, title: 'У кого лежит', noneLabel: 'Ни у кого' }} />
<Story name="Восемь игроков" args={{ players: crowd, chosen: idsOf(crowd.slice(1)) }} />
<Story name="Блок" args={{ asBlock: true, title: 'Кто играет', chosen: idsOf(players) }} />
<Story
  name="Блок, восемь игроков"
  args={{ asBlock: true, title: 'Кто играет', players: crowd, chosen: idsOf(crowd) }}
/>

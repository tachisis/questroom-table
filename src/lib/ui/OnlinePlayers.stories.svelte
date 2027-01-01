<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import OnlinePlayers from './OnlinePlayers.svelte'

  const participants = [
    { id: 'master', name: 'Мастер' },
    ...[1, 2, 3, 4].map((n) => ({ id: `player_${n}`, name: `Игрок ${n}` })),
  ]
  const crowd = [...participants, ...[5, 6, 7, 8].map((n) => ({ id: `player_${n}`, name: `Игрок ${n}` }))]

  const { Story } = defineMeta({
    title: 'Компоненты/OnlinePlayers',
    id: 'components-onlineplayers',
    component: OnlinePlayers,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Два за столом" args={{ online: ['master', 'player_1'], profileId: 'player_1', participants }} />
<Story name="Все участники" args={{ online: participants.map((item) => item.id), profileId: 'master', participants }} />
<Story name="Никого нет" args={{ online: [], profileId: 'player_1', participants }} />
<Story name="Восемь игроков" args={{ online: ['master', 'player_7'], profileId: 'master', participants: crowd }} />

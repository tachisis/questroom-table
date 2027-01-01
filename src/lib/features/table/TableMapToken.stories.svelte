<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../../.storybook/StoryFrame.svelte'
  import TableMapToken from './TableMapToken.svelte'

  const { Story } = defineMeta({
    title: 'Стол/TableMapToken',
    id: 'table-tablemaptoken',
    component: TableMapToken,
    decorators: [() => ({ Component: StoryFrame })],
    args: { name: 'Игрок 1', kind: 'player', 'aria-label': 'Фишка' },
  })
</script>

<Story name="Игрок" />
<Story name="Своя" args={{ own: true }} />
<Story name="NPC" args={{ name: 'Имя NPC', kind: 'npc' }} />
<Story name="Неизвестный" args={{ name: 'Неизвестный', kind: 'npc', unknown: true }} />
<Story name="NPC в засаде" args={{ name: 'Имя NPC', kind: 'npc', ambush: true }} />
<Story name="Выбрана" args={{ name: 'Длинное имя второго NPC', kind: 'npc', selected: true }} />
<Story name="В ленте без подписи" args={{ compact: true }} />

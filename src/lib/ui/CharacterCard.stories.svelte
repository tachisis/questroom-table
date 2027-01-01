<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CharacterCard from './CharacterCard.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CharacterCard',
    id: 'components-charactercard',
    component: CharacterCard,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { kind: { control: 'inline-radio', options: ['npc', 'player'] } },
    args: {
      name: 'Пётр Глаголев',
      alias: null,
      role: 'Помощник продюсера Дениса',
      kind: 'npc',
      dead: false,
      selected: false,
    },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 160px; display: grid">
    <CharacterCard name="" kind="npc" {...args} />
  </div>
{/snippet}

<Story name="NPC" />
<Story name="С кличкой" args={{ name: 'Имя персонажа', alias: 'Кличка', role: 'Журналист', kind: 'player' }} />
<Story name="Выбрана" args={{ selected: true }} />
<Story name="Мёртв" args={{ name: 'Имя NPC', role: 'Сторож', dead: true }} />
<Story name="Скрыт от игроков" args={{ name: 'Имя NPC', role: 'Роль', concealed: true }} />

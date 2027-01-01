<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import NpcPicker from './NpcPicker.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/NpcPicker',
    id: 'components-npcpicker',
    component: NpcPicker,
    decorators: [() => ({ Component: StoryFrame })],
    args: {
      label: 'Добавить NPC из базы',
      npcs: [
        { id: '1', name: 'Имя NPC', occupation: 'Род занятий', selected: true },
        { id: '2', name: 'Второй NPC', selected: false },
      ],
      onchange: () => {},
    },
  })
</script>

<Story name="Закрыт" />
<Story name="NPC нет" args={{ npcs: [], label: 'Выбрать NPC…', emptyText: 'NPC пока нет.' }} />
<Story name="Неактивен" args={{ npcs: [], label: 'В базе пока нет NPC', disabled: true }} />

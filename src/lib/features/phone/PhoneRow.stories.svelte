<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import PhoneRow from './PhoneRow.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneRow',
    id: 'phone-phonerow',
    component: PhoneRow,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    args: {
      party: STORY_PARTIES.player,
      assets: STORY_ASSETS,
      name: 'Имя персонажа',
      note: 'Ты: Встретимся у ворот',
      time: '21:44',
      count: 0,
      pair: false,
      onclick: () => {},
    },
  })
</script>

<Story name="Переписка" />
<Story name="Непрочитанные" args={{ note: 'Ты где?', count: 3 }} />
<Story
  name="Неизвестный для мастера"
  args={{
    party: STORY_PARTIES.unknown,
    name: 'Неизвестный [Имя NPC]',
    pair: true,
    note: '…4821 · Ворота закрыты',
  }}
/>
<Story
  name="Контакт с действием"
  args={{ party: STORY_PARTIES.npc, name: 'Имя NPC', note: 'Сторож', time: undefined, onclick: undefined }}
>
  <SecondaryButton>Убрать</SecondaryButton>
</Story>

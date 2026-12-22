<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import PhoneRow from './PhoneRow.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneRow',
    component: PhoneRow,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    args: {
      party: STORY_PARTIES.player,
      assets: STORY_ASSETS,
      name: 'Борис Ветров',
      note: 'Ты: Встретимся у касс',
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
    name: 'Неизвестный [Василиса Ярцева]',
    pair: true,
    note: '…4821 · Парк закрыт',
  }}
/>
<Story
  name="Контакт с действием"
  args={{ party: STORY_PARTIES.npc, name: 'Василиса Ярцева', note: 'Билетёрша', time: undefined, onclick: undefined }}
>
  <SecondaryButton>Убрать</SecondaryButton>
</Story>

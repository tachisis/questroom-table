<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import CornerStoryFrame from '../../../../.storybook/CornerStoryFrame.svelte'
  import PhoneNotificationCard from './PhoneNotificationCard.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'
  import './phone.css'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneNotificationCard',
    id: 'phone-phonenotificationcard',
    component: PhoneNotificationCard,
    decorators: [() => ({ Component: CornerStoryFrame })],
    args: {
      party: STORY_PARTIES.npc,
      assets: STORY_ASSETS,
      sender: 'Имя NPC',
      count: 1,
      time: 'сейчас',
      onopen: () => {},
      onhide: () => {},
    },
  })
</script>

<Story name="Одно сообщение" />
<Story
  name="Несколько отправителей"
  args={{ party: STORY_PARTIES.unknown, sender: 'Неизвестный и ещё 2', count: 5, time: '21:44' }}
/>
<Story name="Свёрнуто" args={{ count: 5, collapsed: true }} />

<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import WideStoryFrame from '../../../../.storybook/WideStoryFrame.svelte'
  import PhoneNotificationCard from './PhoneNotificationCard.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'
  import './phone.css'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneNotificationCard',
    component: PhoneNotificationCard,
    decorators: [() => ({ Component: WideStoryFrame })],
    render: template,
    args: {
      party: STORY_PARTIES.npc,
      assets: STORY_ASSETS,
      sender: 'Василиса Ярцева',
      count: 1,
      time: 'сейчас',
      onopen: () => {},
      onhide: () => {},
    },
  })
</script>

<!-- The card is fixed to the corner of the window: transform makes this box its window -->
{#snippet template(args: ComponentProps<typeof PhoneNotificationCard>)}
  <div style="width: 410px; height: 170px; transform: translate(0)">
    <PhoneNotificationCard {...args} />
  </div>
{/snippet}

<Story name="Одно сообщение" />
<Story
  name="Несколько отправителей"
  args={{ party: STORY_PARTIES.unknown, sender: 'Неизвестный и ещё 2', count: 5, time: '21:44' }}
/>
<Story name="Свёрнуто" args={{ count: 5, collapsed: true }} />

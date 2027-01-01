<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import PhoneHeader from './PhoneHeader.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'

  const back = { label: 'Назад', count: 0, onclick: () => {} }

  const { Story } = defineMeta({
    title: 'Телефон/PhoneHeader',
    id: 'phone-phoneheader',
    component: PhoneHeader,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    args: { title: 'Переписки', subtitle: 'Телефон · Игрок 1' },
  })
</script>

<Story name="Раздел" />
<Story name="С кнопкой назад" args={{ title: 'Добавить NPC', subtitle: 'Телефонная книжка · Игрок 1', back }} />
<Story name="Переписка, есть непрочитанные в других" args={{ back: { ...back, count: 2 } }}>
  <PhoneAvatar party={STORY_PARTIES.unknown} assets={STORY_ASSETS} />
  <div class="phone-header-text">
    <h2 class="phone-name">Неизвестный</h2>
    <span class="phone-note">номер …4821</span>
  </div>
</Story>

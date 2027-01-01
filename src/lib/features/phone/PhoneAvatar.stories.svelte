<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { STORY_ASSETS, STORY_PARTIES } from './phone-story-data.ts'

  // A drawn stand-in for a photo
  const portrait =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><path fill="#3a4a63" d="M0 0h3v4H0z"/><circle fill="#c9ccd3" cx="1.5" cy="1.2" r=".7"/><path fill="#c9ccd3" d="M.2 4c0-3 2.600-3 2.600 0z"/></svg>',
    )

  const { Story } = defineMeta({
    title: 'Телефон/PhoneAvatar',
    id: 'phone-phoneavatar',
    component: PhoneAvatar,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    argTypes: { size: { control: 'inline-radio', options: ['medium', 'large'] } },
    args: { party: STORY_PARTIES.npc, assets: STORY_ASSETS, size: 'medium' },
  })
</script>

<Story name="Без портрета" />
<Story
  name="С портретом"
  args={{ party: { ...STORY_PARTIES.npc, portrait_path: 'npc' }, assets: { url: () => portrait } }}
/>
<Story name="Неизвестный" args={{ party: STORY_PARTIES.unknown }} />
<Story name="Аноним, 44 px" args={{ party: STORY_PARTIES.anon, size: 'large' }} />

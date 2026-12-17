<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import { TABLE_PARTICIPANTS as participants } from '../auth/profiles.ts'
  import OnlinePlayers from './OnlinePlayers.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/OnlinePlayers',
    component: OnlinePlayers,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Два за столом" args={{ online: ['master', 'den'], profileId: 'den', participants }} />
<Story
  name="Все участники"
  args={{ online: ['master', 'kolya', 'kostya', 'vadim', 'den'], profileId: 'master', participants }}
/>
<Story name="Никого нет" args={{ online: [], profileId: 'den', participants }} />

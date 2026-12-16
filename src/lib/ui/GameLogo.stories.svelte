<script module>
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import GameLogo from './GameLogo.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/GameLogo',
    component: GameLogo,
    decorators: [() => ({ Component: StoryFrame })],
    args: { compact: false },
  })
</script>

<Story name="Логотип" />

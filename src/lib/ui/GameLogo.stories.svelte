<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import GameLogo from './GameLogo.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/GameLogo',
    id: 'components-gamelogo',
    component: GameLogo,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { variant: { control: 'inline-radio', options: ['default', 'header'] } },
    args: { variant: 'default' },
  })
</script>

<Story name="Логотип" />

<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import RevealButton from './RevealButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/RevealButton',
    id: 'components-revealbutton',
    component: RevealButton,
    decorators: [() => ({ Component: StoryFrame })],
    args: { isOpen: false, busy: false, testId: 'reveal', onpress: () => {} },
  })
</script>

<Story name="Скрыто" />
<Story name="Открыто" args={{ isOpen: true }} />
<Story name="Сохраняется" args={{ busy: true }} />

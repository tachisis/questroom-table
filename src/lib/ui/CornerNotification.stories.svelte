<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import CornerStoryFrame from '../../../.storybook/CornerStoryFrame.svelte'
  import CornerNotification from './CornerNotification.svelte'
  import Icon from './Icon.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CornerNotification',
    id: 'components-cornernotification',
    component: CornerNotification,
    decorators: [() => ({ Component: CornerStoryFrame })],
    render: template,
    args: {
      label: 'Уведомление о находке',
      icon: 'document',
      foldedLabel: 'Новая находка: Записка',
      title: 'Новая находка',
      text: 'Записка',
      count: 1,
      testId: 'story-notification',
      onopen: () => {},
      onhide: () => {},
    },
  })
</script>

{#snippet picture()}<Icon name="document" />{/snippet}

{#snippet template(args: Omit<ComponentProps<typeof CornerNotification>, 'picture'>)}
  <CornerNotification {...args} {picture} />
{/snippet}

<Story name="Одно" />
<Story name="Несколько, со временем" args={{ title: 'Новые находки · 3', count: 3, time: '21:44' }} />
<Story name="Свёрнуто" args={{ count: 3, folded: true }} />

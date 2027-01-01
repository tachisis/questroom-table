<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CornerFrame from './CornerFrame.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CornerFrame',
    id: 'components-cornerframe',
    component: CornerFrame,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { tone: { control: 'inline-radio', options: ['red', 'red-dim', 'cyan'] } },
    args: { tone: 'red-dim', size: 16, thickness: 3, glow: 6, flicker: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div
    style="position: relative; width: 240px; height: 140px; display: grid; place-items: center; color: var(--red); font: 600 64px/1 var(--font-display)"
  >
    <CornerFrame {...args} />
    17
  </div>
{/snippet}

<Story name="Результат броска" />
<Story name="Логотип" args={{ tone: 'red', size: 22, thickness: 4, flicker: true }} />
<Story name="Ожидание" args={{ tone: 'cyan', size: 14, thickness: 2, glow: 0 }} />

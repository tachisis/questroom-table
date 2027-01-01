<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import StatDots from './StatDots.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/StatDots',
    id: 'components-statdots',
    component: StatDots,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: {
      value: { control: { type: 'range', min: 1, max: 10 } },
      size: { control: 'inline-radio', options: ['medium', 'small'] },
    },
    args: { value: 7, label: 'Сон', size: 'medium' },
  })

  let editable = $state(5)
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 220px">
    <StatDots value={7} label="Сон" {...args} />
  </div>
{/snippet}

<Story name="Высокий" />
<Story name="Средний" args={{ value: 5 }} />
<Story name="Низкий" args={{ value: 2 }} />
<Story name="Маленький" args={{ value: 9, size: 'small' }} />
<Story name="Редактируемый">
  {#snippet template()}
    <div style="width: 220px">
      <StatDots value={editable} label="Голод" onselect={(value) => (editable = value)} />
    </div>
  {/snippet}
</Story>

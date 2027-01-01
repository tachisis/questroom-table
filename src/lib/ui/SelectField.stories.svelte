<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import SelectField from './SelectField.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/SelectField',
    id: 'components-selectfield',
    component: SelectField,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { size: { control: 'inline-radio', options: ['medium', 'small'] } },
    args: { size: 'medium', highlighted: false, disabled: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 280px">
    <SelectField {...args}>
      <option value="">Выбери локацию</option>
      <option value="location-1">Локация 1</option>
      <option value="location-2">Локация 2</option>
    </SelectField>
  </div>
{/snippet}

<Story name="Обычный" />
<Story name="Маленький" args={{ size: 'small' }} />
<Story name="С иконкой" args={{ size: 'small', icon: 'person' }} />
<Story name="Выбран" args={{ size: 'small', icon: 'person', highlighted: true }} />
<Story name="Неактивен" args={{ disabled: true }} />

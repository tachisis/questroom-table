<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import SearchField from './SearchField.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/SearchField',
    id: 'components-searchfield',
    component: SearchField,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { size: { control: 'inline-radio', options: ['medium', 'small'] } },
    args: { label: 'Поиск персонажа', placeholder: 'ФИО или кличка', value: '', size: 'medium', disabled: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 260px">
    <SearchField label="Поиск" {...args} />
  </div>
{/snippet}

<Story name="Пустой" />
<Story name="С запросом" args={{ value: 'Имя NPC' }} />
<Story name="Маленький" args={{ size: 'small', placeholder: 'Название сцены', value: 'сцена' }} />
<Story name="Неактивен" args={{ disabled: true }} />

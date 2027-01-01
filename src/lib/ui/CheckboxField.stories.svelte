<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CheckboxField from './CheckboxField.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CheckboxField',
    id: 'components-checkboxfield',
    component: CheckboxField,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: { label: 'Живые', checked: false, disabled: false },
  })
</script>

{#snippet template({ label, ...args }: ComponentProps<typeof CheckboxField> & { label: string })}
  <div style="width: 248px">
    <CheckboxField {...args}>{label}</CheckboxField>
  </div>
{/snippet}

<Story name="Не отмечен" />
<Story name="Отмечен" args={{ checked: true }} />
<Story name="Отмечена часть" args={{ indeterminate: true, count: '2 из 4' }} />
<Story name="Со счётчиком" args={{ count: 4 }} />
<Story name="Отмечен со счётчиком" args={{ checked: true, count: 4 }} />
<Story name="Неактивен" args={{ disabled: true, count: 0 }} />
<Story name="Один из нескольких" args={{ name: 'story', checked: true }} />
<Story name="Маленький" args={{ size: 'small', checked: true }} />
<Story name="Список фильтров">
  {#snippet template()}
    <div style="width: 248px; display: flex; flex-direction: column; gap: 2px">
      <CheckboxField count={12}>Все персонажи</CheckboxField>
      <CheckboxField checked count={8}>NPC</CheckboxField>
      <CheckboxField count={9}>Живые</CheckboxField>
      <CheckboxField checked count={2}>Мёртвые</CheckboxField>
      <CheckboxField count={1}>Неизвестно</CheckboxField>
    </div>
  {/snippet}
</Story>

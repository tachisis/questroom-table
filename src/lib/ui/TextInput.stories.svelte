<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import TextInput from './TextInput.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/TextInput',
    id: 'components-textinput',
    component: TextInput,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: {
      variant: { control: 'inline-radio', options: ['default', 'title'] },
      size: { control: 'inline-radio', options: ['medium', 'small'] },
    },
    args: { value: '', placeholder: 'Например, смотритель', variant: 'default', size: 'medium', error: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 320px">
    <TextInput {...args} />
  </div>
{/snippet}

<Story name="Пустое" />
<Story name="Заполнено" args={{ value: 'Смотритель маяка' }} />
<Story name="Название" args={{ variant: 'title', value: 'Сцена 1' }} />
<Story name="Маленькое" args={{ size: 'small', value: 'Карта 1' }} />
<Story name="Ошибка" args={{ variant: 'title', value: '', placeholder: 'ФИО NPC', error: true }} />
<Story name="Неактивно" args={{ value: 'Карта 2', disabled: true }} />

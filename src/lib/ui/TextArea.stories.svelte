<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import TextArea from './TextArea.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/TextArea',
    id: 'components-textarea',
    component: TextArea,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { size: { control: 'inline-radio', options: ['medium', 'tall', 'article', 'fill', 'message'] } },
    args: { value: '', placeholder: 'Что должно случиться, кто что знает, чего не говорить', size: 'medium' },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 360px; height: 220px; display: flex; flex-direction: column">
    <TextArea {...args} />
  </div>
{/snippet}

<Story name="Пустое" />
<Story name="С текстом" args={{ value: 'Игрок 1 не знает, что Игрок 2 видел его у ворот.\nНе говорить про ключ.' }} />
<Story name="Высокое" args={{ size: 'tall' }} />
<Story name="На всю высоту" args={{ size: 'fill', value: 'Заметки игрока занимают всю свободную высоту панели.' }} />
<Story name="Неактивно" args={{ disabled: true, value: 'Загружаю заметки…' }} />
<Story name="Сообщение" args={{ size: 'message', placeholder: 'Сообщение' }} />
<Story
  name="Сообщение, несколько строк"
  args={{ size: 'message', value: 'Встретимся у ворот.\nЗахвати фонарь.\nИ никому не говори.' }}
/>

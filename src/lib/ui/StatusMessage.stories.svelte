<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import StatusMessage from './StatusMessage.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/StatusMessage',
    id: 'components-statusmessage',
    component: StatusMessage,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { tone: { control: 'inline-radio', options: ['hint', 'info', 'error'] } },
    args: { tone: 'hint', text: 'Выбери профиль, затем введи пароль.' },
  })
</script>

{#snippet template({ text, ...args }: Record<string, unknown>)}
  <div style="width: 360px">
    <StatusMessage {...args}>{text}</StatusMessage>
  </div>
{/snippet}

<Story name="Подсказка" />
<Story name="Информация" args={{ tone: 'info', icon: 'check', text: 'Доступ открыт. Загружаем стол…' }} />
<Story name="Ошибка" args={{ tone: 'error', icon: 'alert', text: 'Неверный пароль. Проверь раскладку и Caps Lock.' }} />

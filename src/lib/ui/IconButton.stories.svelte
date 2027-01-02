<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import IconButton from './IconButton.svelte'
  import { ICON_PATHS } from './Icon.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/IconButton',
    id: 'components-iconbutton',
    component: IconButton,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: {
      icon: { control: 'select', options: Object.keys(ICON_PATHS) },
      size: { control: 'inline-radio', options: ['medium', 'large'] },
      tone: { control: 'inline-radio', options: ['default', 'plain', 'danger', 'alert', 'primary'] },
    },
    args: { icon: 'close', label: 'Закрыть', size: 'medium', tone: 'default', disabled: false },
  })
</script>

<Story name="Закрыть" />
<Story name="Редактировать" args={{ icon: 'edit', label: 'Редактировать досье' }} />
<Story name="Неактивна" args={{ icon: 'edit', label: 'Редактировать досье', disabled: true }} />
<Story name="Круглая, 44 px" args={{ size: 'large' }} />
<Story name="Без рамки" args={{ icon: 'left', label: 'Назад', size: 'large', tone: 'plain' }} />
<Story name="Удаление" args={{ icon: 'trash', label: 'Удалить', tone: 'danger' }} />
<Story name="Удаление поверх картинки" args={{ icon: 'trash', label: 'Удалить фото', tone: 'alert' }} />
<Story name="Переключатель включён" args={{ icon: 'eye', label: 'Скрыть от игроков', lit: true }} />
<Story name="Переключатель выключен" args={{ icon: 'eye-off', label: 'Открыть игрокам', lit: false }} />
<Story
  name="Переключатель с подписью"
  args={{ icon: 'eye-off', label: 'Скрыто. Открыть игрокам', caption: 'Скрыто', lit: false }}
/>
<Story name="С пульсом" args={{ icon: 'cursor', label: 'Выбирать элементы', size: 'large', lit: false, pulse: true }} />
<Story name="Главная" args={{ icon: 'send', label: 'Отправить', size: 'large', tone: 'primary' }} />
<Story
  name="Главная, неактивна"
  args={{ icon: 'send', label: 'Отправить', size: 'large', tone: 'primary', disabled: true }}
/>

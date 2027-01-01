<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/SecondaryButton',
    id: 'components-secondarybutton',
    component: SecondaryButton,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { tone: { control: 'inline-radio', options: ['default', 'danger', 'confirm'] } },
    args: { label: 'Сохранить', tone: 'default', plain: false, wide: false, disabled: false },
  })
</script>

{#snippet template({ label, ...args }: ComponentProps<typeof SecondaryButton> & { label: string })}
  <div style="width: 268px">
    <SecondaryButton {...args}>{label}</SecondaryButton>
  </div>
{/snippet}

<Story name="Обычная" />
<Story name="На всю ширину" args={{ wide: true, label: '+ Новая сцена' }} />
<Story name="Удаление" args={{ tone: 'danger', label: 'Удалить' }} />
<Story name="Подтверждение" args={{ tone: 'confirm', label: 'Точно удалить?' }} />
<Story name="Неактивна" args={{ disabled: true }} />
<Story name="Без рамки" args={{ plain: true, label: 'О проекте' }} />

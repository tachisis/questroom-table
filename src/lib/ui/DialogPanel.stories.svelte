<script module>
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import DialogPanel from './DialogPanel.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/DialogPanel',
    component: DialogPanel,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: { err: false },
  })
</script>

{#snippet template(args)}
  <DialogPanel {...args}>
    <h2 class="dialog-title">Выбери свой профиль</h2>
    <p class="dialog-text">Пять мест за столом. Выбери своё и введи пароль.</p>
  </DialogPanel>
{/snippet}

<Story name="Обычная" />
<Story name="Ошибка" args={{ err: true }} />

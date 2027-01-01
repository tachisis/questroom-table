<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import DialogPanel from './DialogPanel.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/DialogPanel',
    id: 'components-dialogpanel',
    component: DialogPanel,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: { err: false },
  })
</script>

{#snippet template(args: ComponentProps<typeof DialogPanel>)}
  <DialogPanel {...args}>
    <h2 class="dialog-title">Выбери свой профиль</h2>
    <p class="dialog-text">Пять мест за столом. Выбери своё и введи пароль.</p>
  </DialogPanel>
{/snippet}

<Story name="Обычная" />
<Story name="Плотная" args={{ compact: true }} />
<Story name="Ошибка" args={{ err: true }} />

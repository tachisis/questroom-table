<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import Icon from './Icon.svelte'
  import PrimaryButton from './PrimaryButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/PrimaryButton',
    id: 'components-primarybutton',
    component: PrimaryButton,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    argTypes: { size: { control: 'inline-radio', options: ['large', 'medium', 'small'] } },
    args: { label: 'Войти', size: 'medium', loading: false, ok: false, disabled: false },
  })
</script>

<!-- the 412 px column is the panel width, where the large button stretches -->
{#snippet template({ label, ...args }: ComponentProps<typeof PrimaryButton> & { label: string })}
  <div style="width: 412px">
    <PrimaryButton {...args}>
      <span>{label}</span><Icon name="arrow-right" />
    </PrimaryButton>
  </div>
{/snippet}

<Story name="Большая" args={{ size: 'large' }} />
<Story name="Средняя" />
<Story name="Маленькая" args={{ size: 'small' }} />
<Story name="Неактивна" args={{ disabled: true }} />
<Story name="Загрузка" args={{ loading: true }} />
<Story name="Успех" args={{ ok: true, label: 'Доступ открыт' }} />

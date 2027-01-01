<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import FieldLabel from './FieldLabel.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/FieldLabel',
    id: 'components-fieldlabel',
    component: FieldLabel,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { tone: { control: 'inline-radio', options: ['muted', 'info', 'alert'] } },
    args: { tone: 'muted', wrap: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 320px">
    <FieldLabel {...args}><span>Фото сцены · <b>3 из 4</b></span><span>видят игроки</span></FieldLabel>
  </div>
{/snippet}

<Story name="С контекстом справа" {template} />
<Story name="Голубая" args={{ tone: 'info' }}>
  {#snippet template(args)}
    <FieldLabel {...args}>Ожидание</FieldLabel>
  {/snippet}
</Story>
<Story name="Красная, с переносом" args={{ tone: 'alert', wrap: true }}>
  {#snippet template(args)}
    <div style="width: 200px">
      <FieldLabel {...args}>Видят: Игрок 1, Игрок 2 и Игрок 3</FieldLabel>
    </div>
  {/snippet}
</Story>

<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import Pill from './Pill.svelte'
  import PillList from './PillList.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/Pill',
    component: Pill,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Связи персонажа">
  {#snippet template()}
    <PillList>
      <Pill>Денис Ярцев</Pill>
      <Pill>Мышка</Pill>
      <Pill>Пельмень</Pill>
    </PillList>
  {/snippet}
</Story>
<Story name="NPC на столе">
  {#snippet template()}
    <PillList>
      <Pill tone="selected" avatar={{ letter: 'Я' }} remove={{ label: 'Убрать со стола: Яков', onclick: () => {} }}>
        Яков
      </Pill>
      <Pill tone="selected" avatar={{ letter: 'Т' }} remove={{ label: 'Убрать со стола: Тимофей', onclick: () => {} }}>
        Тимофей
      </Pill>
    </PillList>
  {/snippet}
</Story>
<Story name="NPC в истории">
  {#snippet template()}
    <PillList>
      <Pill tone="selected" avatar={{ letter: 'Р' }}>Рая Дубинская</Pill>
    </PillList>
  {/snippet}
</Story>

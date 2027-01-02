<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import TabButton from './TabButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/TabButton',
    id: 'components-tabbutton',
    component: TabButton,
    decorators: [() => ({ Component: StoryFrame })],
  })
  const tabs = [
    { label: 'Сцена', selected: true },
    { label: 'Персонажи', selected: false },
    { label: 'Заметки', selected: false },
  ]
</script>

<Story name="Вкладки">
  {#snippet template()}
    <div style="width: 352px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px" role="tablist">
      {#each tabs as tab (tab.label)}
        <TabButton role="tab" selected={tab.selected} aria-selected={tab.selected}>{tab.label}</TabButton>
      {/each}
    </div>
  {/snippet}
</Story>
<Story name="Со счётчиком">
  {#snippet template()}
    <div style="width: 268px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px">
      <TabButton selected count={12}>Сцены</TabButton>
      <TabButton count={4}>Локации</TabButton>
      <TabButton count={9}>NPC</TabButton>
      <TabButton count={3}>История</TabButton>
    </div>
  {/snippet}
</Story>
<Story name="Разделы страницы">
  {#snippet template()}
    <div style="display: flex; gap: 28px" role="tablist">
      <TabButton variant="section" role="tab" selected aria-selected>Локации</TabButton>
      <TabButton variant="section" role="tab" aria-selected={false} count={2}>Находки</TabButton>
      <TabButton variant="section" role="tab" aria-selected={false}>Мир</TabButton>
    </div>
  {/snippet}
</Story>
<Story name="Длинная подпись">
  {#snippet template()}
    <div style="width: 72px; display: grid"><TabButton title="Александра">Александра</TabButton></div>
  {/snippet}
</Story>
<Story name="Неактивна">
  {#snippet template()}
    <div style="width: 120px; display: grid"><TabButton disabled>Игрок 1</TabButton></div>
  {/snippet}
</Story>

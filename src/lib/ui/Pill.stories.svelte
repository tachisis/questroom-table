<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import Pill from './Pill.svelte'
  import PillList from './PillList.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/Pill',
    id: 'components-pill',
    component: Pill,
    decorators: [() => ({ Component: StoryFrame })],
  })
</script>

<Story name="Связи персонажа">
  {#snippet template()}
    <PillList>
      <Pill>Имя персонажа</Pill>
      <Pill>NPC 1</Pill>
      <Pill>NPC 2</Pill>
    </PillList>
  {/snippet}
</Story>
<Story name="NPC на столе">
  {#snippet template()}
    <PillList>
      <Pill tone="selected" avatar={{ letter: 'И' }} remove={{ label: 'Убрать со стола: Имя NPC', onclick: () => {} }}>
        Имя NPC
      </Pill>
      <Pill
        tone="selected"
        avatar={{ letter: 'В' }}
        remove={{ label: 'Убрать со стола: Второй NPC', onclick: () => {} }}
      >
        Второй NPC
      </Pill>
    </PillList>
  {/snippet}
</Story>
<Story name="NPC в истории">
  {#snippet template()}
    <PillList>
      <Pill tone="selected" avatar={{ letter: 'И' }}>Имя NPC</Pill>
    </PillList>
  {/snippet}
</Story>
<Story name="С переключателем засады">
  {#snippet template()}
    <PillList>
      {#each [false, true] as pressed (pressed)}
        <Pill
          tone="selected"
          avatar={{ letter: 'И' }}
          toggle={{ icon: 'mask', label: 'Спрятать в засаду: Имя NPC', pressed, onclick: () => {} }}
          remove={{ label: 'Убрать со стола: Имя NPC', onclick: () => {} }}
        >
          Имя NPC
        </Pill>
      {/each}
    </PillList>
  {/snippet}
</Story>

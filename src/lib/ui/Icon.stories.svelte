<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import Icon, { ICON_PATHS, type IconName } from './Icon.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/Icon',
    id: 'components-icon',
    component: Icon,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { name: { control: 'select', options: Object.keys(ICON_PATHS) } },
    args: { name: 'search', filled: false },
  })
  const names = Object.keys(ICON_PATHS) as IconName[]
</script>

<Story name="Одна иконка" />
<Story name="Все иконки">
  {#snippet template()}
    <div
      style="display: grid; grid-template-columns: repeat(6, 120px); gap: 16px; color: var(--text-2); font: 12px var(--font-mono)"
    >
      {#each names as name (name)}
        <div style="display: flex; align-items: center; gap: 8px">
          <Icon {name} filled={name === 'play' || name === 'stop'} />{name}
        </div>
      {/each}
    </div>
  {/snippet}
</Story>

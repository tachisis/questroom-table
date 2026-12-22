<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ProfileIcon from './ProfileIcon.svelte'
  import { PROFILE_ICONS } from './profile-icons.ts'

  const icons = Object.keys(PROFILE_ICONS)
  const { Story } = defineMeta({
    title: 'Компоненты/ProfileIcon',
    component: ProfileIcon,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { icon: { control: 'select', options: icons } },
    args: { icon: icons[0] },
  })
</script>

<Story name="Одна иконка" />
<Story name="Запасная иконка" args={{ icon: null }} />
<Story name="Весь набор">
  {#snippet template()}
    <div
      style="display: grid; grid-template-columns: repeat(4, 120px); gap: 16px; color: var(--text-2); font: 12px var(--font-mono)"
    >
      {#each icons as icon (icon)}
        <div style="display: grid; justify-items: center; gap: 8px"><ProfileIcon {icon} />{icon}</div>
      {/each}
    </div>
  {/snippet}
</Story>

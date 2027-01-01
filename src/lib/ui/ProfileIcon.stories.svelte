<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import ProfileIcon from './ProfileIcon.svelte'
  import { PROFILE_ICONS } from './profile-icons.ts'

  const icons = Object.keys(PROFILE_ICONS)
  const { Story } = defineMeta({
    title: 'Компоненты/ProfileIcon',
    id: 'components-profileicon',
    component: ProfileIcon,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { icon: { control: 'select', options: icons } },
    args: { icon: icons[0] },
  })
</script>

<Story name="Одна иконка" />
<Story name="Запасная иконка" args={{ icon: null }} />
<Story
  name="Своя иконка"
  args={{
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.6 5.7 21.5l1.6-7.2L2 9.6 9 9z"/></svg>',
  }}
/>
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

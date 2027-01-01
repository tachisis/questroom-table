<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import CharacterPortrait from './CharacterPortrait.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/CharacterPortrait',
    id: 'components-characterportrait',
    component: CharacterPortrait,
    decorators: [() => ({ Component: StoryFrame })],
    render: template,
    args: { url: null, alt: 'Имя NPC', dead: false },
  })
</script>

{#snippet template(args: Record<string, unknown>)}
  <div style="width: 140px">
    <CharacterPortrait {...args} />
  </div>
{/snippet}

<Story name="Без фото" />
<Story name="Мёртв" args={{ dead: true }} />
<Story name="В карточке" args={{ shape: 'card' }} />

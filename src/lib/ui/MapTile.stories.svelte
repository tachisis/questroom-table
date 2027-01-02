<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import MapTile from './MapTile.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/MapTile',
    id: 'components-maptile',
    component: MapTile,
    decorators: [() => ({ Component: StoryFrame })],
    args: { number: '01', label: 'Этаж 1', onclick: () => {} },
  })
</script>

<Story name="Обычная" />
<Story name="Выбрана" args={{ selected: true }} />
<Story name="Скрыта от игроков" args={{ concealed: true }} />
<Story name="Без выбора, в истории" args={{ selected: true, number: undefined, onclick: undefined }} />

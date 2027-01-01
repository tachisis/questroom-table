<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import BottomTabs, { type BottomTab } from './BottomTabs.svelte'

  const tabs: BottomTab[] = [
    { id: 'messages', icon: 'message', label: 'Переписки', count: 3 },
    { id: 'contacts', icon: 'person', label: 'Контакты' },
    { id: 'stats', icon: 'sliders', label: 'Показатели', count: 1 },
    { id: 'roll', icon: 'd20', label: 'Бросок' },
  ]
  const { Story } = defineMeta({
    title: 'Компоненты/BottomTabs',
    id: 'components-bottomtabs',
    component: BottomTabs,
    decorators: [() => ({ Component: StoryFrame })],
    args: { tabs, current: 'messages', label: 'Разделы', testIdPrefix: 'story-tab', onselect: () => {} },
  })
</script>

<Story name="Со счётчиками" />
<Story name="Без счётчиков" args={{ tabs: tabs.map((tab) => ({ ...tab, count: 0 })), current: 'roll' }} />
<Story name="Пять вкладок" args={{ tabs: [...tabs, { id: 'handouts', icon: 'document', label: 'Находки' }] }} />

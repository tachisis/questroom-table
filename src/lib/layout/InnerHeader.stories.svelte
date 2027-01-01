<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import WideStoryFrame from '../../../.storybook/WideStoryFrame.svelte'
  import InnerHeader from './InnerHeader.svelte'

  const { Story } = defineMeta({
    title: 'Раскладка/InnerHeader',
    id: 'layout-innerheader',
    component: InnerHeader,
    decorators: [() => ({ Component: WideStoryFrame })],
    parameters: { layout: 'fullscreen' },
    argTypes: {
      activeRoute: { control: 'inline-radio', options: ['table', 'characters', 'scene-editor'] },
    },
    args: { profileName: 'Игрок 1', isMaster: false, activeRoute: 'table', onlogout: () => {} },
  })
</script>

<Story name="Игрок" />
<Story name="Мастер" args={{ profileName: 'Мастер', isMaster: true, activeRoute: 'scene-editor' }} />
<Story name="Персонажи" args={{ activeRoute: 'characters' }} />
<Story name="Без имени" args={{ profileName: undefined }} />

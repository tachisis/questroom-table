<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import OverlayDialog from './OverlayDialog.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/OverlayDialog',
    id: 'components-overlaydialog',
    component: OverlayDialog,
    args: { title: 'Записка', width: 640, testId: 'story-dialog', onclose: () => {} },
  })
</script>

{#snippet children()}<p>Текст, который читают поверх раздела.</p>{/snippet}

<Story name="По высоте содержимого" args={{ children }} />
<Story name="Во всю высоту" args={{ children, tall: true }} />
<Story name="Со стрелкой назад" args={{ children, onback: () => {} }} />

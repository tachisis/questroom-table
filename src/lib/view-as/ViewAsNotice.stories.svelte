<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import ViewAsNotice from './ViewAsNotice.svelte'

  const { Story } = defineMeta({
    title: 'Раскладка/ViewAsNotice',
    id: 'layout-viewasnotice',
    component: ViewAsNotice,
    args: { problem: 'no-player', onclose: () => {} },
  })
</script>

<Story name="Игрока нет в игре" />

<Story name="Нет миграции" args={{ problem: 'not-applied' }} />

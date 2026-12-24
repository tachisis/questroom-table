<script lang="ts">
  // The rules over the table, like the phone: the player does not leave the scene. Mounted while it is open.
  import { onMount } from 'svelte'
  import { listRuleSections, type RuleSection } from '../../repositories/world.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import MaterialsListState from './MaterialsListState.svelte'
  import RulesText from './RulesText.svelte'

  let { isMaster, onclose }: { isMaster: boolean; onclose: () => void } = $props()

  const feed = new MaterialsFeed<RuleSection[]>(() => listRuleSections(supabase))
  const sections = $derived(feed.data ?? [])

  onMount(() => feed.start())
</script>

<OverlayDialog title="Правила" closeLabel="Закрыть правила" tall testId="rules-dialog" {onclose}>
  <MaterialsListState
    loadingText="Загружаем правила…"
    errorTitle="Правила не загрузились"
    emptyTitle={isMaster ? 'Правил пока нет' : 'Мастер ещё не записал правила'}
    emptyText={isMaster ? 'Написать их можно в «Материалах», на вкладке «Правила».' : undefined}
    loaded={feed.data !== null}
    failed={feed.failed}
    empty={sections.length === 0}
    onretry={feed.retry}
  >
    <RulesText {sections} />
  </MaterialsListState>
</OverlayDialog>

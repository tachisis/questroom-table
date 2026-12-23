<script lang="ts">
  // The die the participant has thrown, over the table or over the smartphone view. The parent mounts it while
  // ownRoll.current is set and this view is on the screen.
  import { onDestroy } from 'svelte'
  import TableDie from './TableDie.svelte'
  import { ownRoll } from './own-roll.svelte.ts'

  let { rollerName }: { rollerName: string } = $props()

  onDestroy(ownRoll.leaveLayer)
</script>

<TableDie
  {rollerName}
  label={ownRoll.current?.label?.text}
  hidden={ownRoll.current?.hidden}
  onsettle={ownRoll.record}
  ondone={ownRoll.remove}
/>

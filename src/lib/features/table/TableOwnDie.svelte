<script lang="ts">
  // The die the participant has thrown, over the table or over the smartphone view. The parent mounts it while
  // ownRoll.current is set and this view is on the screen.
  import { onDestroy } from 'svelte'
  import TableDie from './TableDie.svelte'
  import { ownRoll } from './own-roll.svelte.ts'

  let { rollerName }: { rollerName: string } = $props()

  onDestroy(ownRoll.leaveLayer)
</script>

{#if ownRoll.current}
  <TableDie
    own
    {rollerName}
    label={ownRoll.current.label?.text}
    hidden={ownRoll.current.hidden}
    value={ownRoll.current.value}
    onsettle={ownRoll.land}
    ondone={ownRoll.remove}
  />
{/if}

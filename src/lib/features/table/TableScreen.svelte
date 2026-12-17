<script lang="ts">
  // The page shell belongs to InnerLayout; this screen owns table data subscriptions.
  import { auth } from '../../stores/auth.svelte.ts'
  import { initPresence, presence } from '../../stores/presence.svelte.ts'
  import { initTableState, tableState } from '../../stores/table-state.svelte.ts'
  import { TABLE_PARTICIPANTS } from '../../auth/profiles.ts'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import OnlinePlayers from '../../ui/OnlinePlayers.svelte'

  $effect(() => {
    return initTableState()
  })

  $effect(() => {
    const profileId = auth.profileId
    if (!profileId) return
    return initPresence(profileId)
  })
</script>

<section
  class="table-screen"
  class:is-scene-active={tableState.activeSceneId !== null}
  data-testid="table-screen"
  data-scene-state={tableState.activeSceneId ? 'active' : 'waiting'}
  aria-labelledby="table-title"
>
  {#if tableState.activeSceneId}
    <DialogPanel>
      <h2 id="table-title" class="dialog-title">Сцена активна</h2>
      <p class="dialog-text">{tableState.sceneLineText || 'Стол синхронизирован для всех участников.'}</p>
    </DialogPanel>
  {:else}
    <DialogPanel>
      <h2 id="table-title" class="dialog-title">Ожидание запуска сцены</h2>
      <p class="dialog-text">Сцена скоро начнётся</p>
      <OnlinePlayers online={presence.online} profileId={auth.profileId} participants={TABLE_PARTICIPANTS} />
    </DialogPanel>
  {/if}
</section>

<style>
  .table-screen {
    display: grid;
    width: 100%;
    height: 100%;
    place-items: center;
  }

  .table-screen.is-scene-active {
    align-items: start;
  }
</style>

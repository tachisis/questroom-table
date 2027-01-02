<script lang="ts">
  // What can be done with a thing of a character: its owner shows it and passes it on, the master passes it on for them
  // or takes it back (docs/finds.md, section 7)
  import {
    setHandoutOwner,
    showOwnHandout,
    stopHandoutShow,
    transferHandout,
    type Handout,
  } from '../../repositories/handouts.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { ChangeQueue } from '../materials/change-queue.svelte.ts'
  import MaterialsRecipients from '../materials/MaterialsRecipients.svelte'
  import { activeOnly, describeViewers } from '../materials/recipients.ts'
  import { isViewingAsPlayer } from '../../view-as/view-as.ts'

  interface Props {
    handout: Handout
    isMaster: boolean
    // The open choice of players; the window around closes it on Esc
    picker?: 'show' | 'pass' | null
  }
  let { handout, isMaster, picker = $bindable(null) }: Props = $props()

  const changes = new ChangeQueue(handouts.reload)
  const isSaving = $derived(changes.isSaving(handout.id))
  const busy = $derived(isSaving || isViewingAsPlayer)
  const viewers = $derived(activeOnly(handout.viewers))

  function save(change: (id: string) => Promise<void>) {
    const { id } = handout
    picker = null
    void changes.apply(id, () => change(id))
  }

  const showTo = (profileIds: ProfileId[]) => save((id) => showOwnHandout(supabase, id, profileIds))
  const stopShow = () => (isMaster ? save((id) => stopHandoutShow(supabase, id)) : showTo([]))
  const passTo = (profileId: ProfileId) =>
    save((id) => (isMaster ? setHandoutOwner(supabase, id, profileId) : transferHandout(supabase, id, profileId)))
</script>

<div class="handout-owner-actions" data-testid="handout-owner-actions" aria-busy={isSaving}>
  {#if picker && handout.owner}
    <MaterialsRecipients
      title={picker === 'show' ? 'Кому показать' : 'Кому передать'}
      inline
      single={picker === 'pass'}
      except={handout.owner}
      initial={picker === 'show' ? viewers : []}
      submitLabel={(ids) =>
        picker === 'pass' ? 'Передать' : ids.length || !viewers.length ? 'Показать' : 'Скрыть от других'}
      question={picker === 'pass' ? 'Точно передать?' : undefined}
      onsubmit={(ids) => (picker === 'show' ? showTo(ids) : passTo(ids[0]))}
      onclose={() => (picker = null)}
    />
  {:else}
    {#if viewers.length}
      <div class="handout-owner-state">
        <span data-testid="handout-viewers">{describeViewers(handout)}</span>
        <SecondaryButton disabled={busy} data-testid="handout-stop-show" onclick={stopShow}>
          Скрыть от других
        </SecondaryButton>
      </div>
    {/if}
    <div class="handout-owner-buttons">
      {#if !isMaster}
        <SecondaryButton disabled={busy} data-testid="handout-show" onclick={() => (picker = 'show')}>
          Показать
        </SecondaryButton>
      {/if}
      <SecondaryButton disabled={busy} data-testid="handout-pass" onclick={() => (picker = 'pass')}>
        Передать
      </SecondaryButton>
      {#if isMaster}
        <SecondaryButton
          tone="danger"
          disabled={busy}
          data-testid="handout-take"
          onclick={() => save((id) => setHandoutOwner(supabase, id, null))}
        >
          Забрать
        </SecondaryButton>
      {/if}
    </div>
  {/if}
  {#if changes.error}<StatusMessage tone="error" data-testid="handout-owner-error">{changes.error}</StatusMessage>{/if}
</div>

<style>
  .handout-owner-actions {
    display: flex;
    flex-direction: column;
    gap: 12px;

    > :global(.materials-recipients) {
      margin: 0;
    }
  }

  .handout-owner-state,
  .handout-owner-buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 8px;
  }

  .handout-owner-state {
    justify-content: space-between;
    color: var(--cyan-text);
    font: 400 13px/1.45 var(--font-text);
  }
</style>

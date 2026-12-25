<script lang="ts">
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { deleteHandout, type Handout } from '../../repositories/handouts.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import HandoutContent from '../handouts/HandoutContent.svelte'
  import HandoutOwnerActions from '../handouts/HandoutOwnerActions.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    handout: Handout
    imageUrl: string | null
    // «У тебя», «Показывает Игрок 1»
    tag: string
    isMaster: boolean
    // The thing of the player who looks at it
    isOwn: boolean
    panel: MaterialsPanel
    // A change of this handout is being saved
    isBusy: boolean
  }
  let { handout, imageUrl, tag, isMaster, isOwn, panel, isBusy }: Props = $props()

  function removeHandout() {
    const removed = handout
    void panel.apply(removed.id, () => deleteHandout(supabase, removed))
  }
</script>

<article
  class="materials-reading"
  aria-labelledby="materials-view-title"
  data-testid="materials-view"
  data-handout-id={handout.id}
>
  <div class="materials-scroll">
    <div class="materials-column is-text">
      <div class="materials-field">
        {#if tag}<FieldLabel as="p" tone="info" data-testid="materials-handout-tag">{tag}</FieldLabel>{/if}
        <h2 class="materials-heading" id="materials-view-title" tabindex="-1" data-testid="materials-view-title">
          {handout.title}
        </h2>
      </div>
      <HandoutContent {handout} {imageUrl} onzoom={() => (panel.zoomed = 'image')} />
      {#if isOwn}{#key handout.id}<HandoutOwnerActions {handout} isMaster={false} />{/key}{/if}
      {#if isMaster}
        <section class="materials-field">
          <FieldLabel as="h3">
            <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
          </FieldLabel>
          {#if handout.notes}
            <p class="materials-text materials-long-text" data-testid="materials-notes">{handout.notes}</p>
          {:else}
            <p class="materials-void" data-testid="materials-notes-empty">Заметок пока нет</p>
          {/if}
        </section>
      {/if}
    </div>
  </div>
  {#if isMaster && !isWindowTooSmall()}
    <footer class="materials-foot">
      <StatusMessage>Удалённая находка пропадёт у всех, вернуть её нельзя.</StatusMessage>
      <ConfirmButton
        label="Удалить находку"
        data-testid="materials-handout-delete"
        disabled={isBusy}
        onconfirm={removeHandout}
      />
    </footer>
  {/if}
</article>

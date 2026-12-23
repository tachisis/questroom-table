<script lang="ts">
  import { deleteHandout, type Handout } from '../../repositories/handouts.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import MaterialsShot from './MaterialsShot.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    handout: Handout
    imageUrl: string | null
    // «У тебя», «Показывает Игрок 1»
    tag: string
    isMaster: boolean
    panel: MaterialsPanel
    // A change of this handout is being saved
    isBusy: boolean
  }
  let { handout, imageUrl, tag, isMaster, panel, isBusy }: Props = $props()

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
      {#if handout.imagePath}
        <figure class="materials-handout-figure">
          <MaterialsShot
            url={imageUrl}
            label="Картинка: открыть крупно"
            ratio="3 / 2"
            whole
            data-testid="materials-handout-image"
            onclick={() => (panel.zoomed = 'image')}
          />
          {#if handout.caption}
            <figcaption data-testid="materials-handout-caption">{handout.caption}</figcaption>
          {/if}
        </figure>
      {:else}
        <p class="materials-text materials-handout-paper" data-testid="materials-handout-body">{handout.body}</p>
      {/if}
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
  {#if isMaster}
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

<style>
  .materials-handout-paper {
    padding: 20px 24px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    font: 400 16px/1.7 var(--font-text);
    text-wrap: pretty;
  }

  .materials-handout-figure {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;

    figcaption {
      color: var(--text-2);
      font: 400 14px/1.45 var(--font-text);
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
  }
</style>

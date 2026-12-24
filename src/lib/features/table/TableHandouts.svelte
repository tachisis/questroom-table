<script lang="ts">
  // «Находки» in the master panel: opens, shows and gives them out without leaving the table (docs/finds.md, section 6)
  import { setHandoutOwner, setHandoutReaders, type Handout } from '../../repositories/handouts.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { router } from '../../router/router.svelte.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import CornerLoader from '../../ui/CornerLoader.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { ChangeQueue } from '../materials/change-queue.svelte.ts'
  import MaterialsRecipients from '../materials/MaterialsRecipients.svelte'
  import { activeOnly, describeReaders, masterTags } from '../materials/recipients.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'

  interface Props {
    // The one on the table for everyone
    shownId: string | null
    assets: Pick<TableAssetUrls, 'url'>
  }
  let { shownId, assets }: Props = $props()

  const changes = new ChangeQueue(handouts.reload)
  $effect(() => {
    if (changes.error) gameTable.showMessage(changes.error)
  })

  // One list, so that a row keeps the open choice of players when it moves to the other group
  const rows = $derived.by(() => {
    const all = handouts.data ?? []
    const unseen = all.filter((handout) => !handout.isSeen)
    const seen = all.filter((handout) => handout.isSeen)
    return [...unseen, ...seen].map((handout) => ({
      handout,
      heading:
        handout === unseen[0]
          ? { title: 'Ещё не видели', count: unseen.length }
          : handout === seen[0]
            ? { title: 'Уже видели', count: seen.length }
            : null,
    }))
  })

  let expandedId = $state<string | null>(null)
  let picker = $state<'readers' | 'owner' | null>(null)

  function toggleRow(id: string) {
    expandedId = expandedId === id ? null : id
    picker = null
  }

  const togglePicker = (kind: 'readers' | 'owner') => (picker = picker === kind ? null : kind)

  function describe(handout: Handout): string {
    const tags = masterTags(handout)
    return tags.length ? tags.join(' · ') : describeReaders(handout)
  }

  function saveReaders(id: string, profileIds: ProfileId[]) {
    picker = null
    void changes.apply(id, () => setHandoutReaders(supabase, id, profileIds))
  }

  function saveOwner(id: string, profileId: ProfileId | null) {
    picker = null
    void changes.apply(id, () => setHandoutOwner(supabase, id, profileId))
  }

  function toggleShowing(id: string, isShown: boolean) {
    // The showing opens the handout to everyone: the marks made before would close it again
    picker = null
    void changes.apply(id, () => gameTable.showHandout(isShown ? null : id))
  }

  function openMaterials() {
    handouts.requestMaterialsTab()
    router.navigateTo('materials')
  }
</script>

<section class="table-handouts" data-testid="table-handouts">
  {#if handouts.data === null}
    {#if handouts.failed}
      <NoticeBox tone="error">
        Находки не загрузились
        {#snippet actions()}<SecondaryButton onclick={handouts.retry}>Повторить</SecondaryButton>{/snippet}
      </NoticeBox>
    {:else}
      <CornerLoader>Загружаем находки…</CornerLoader>
    {/if}
  {:else}
    {#each rows as { handout, heading } (handout.id)}
      {@const { id, owner } = handout}
      {@const isExpanded = expandedId === id}
      {@const isShown = shownId === id}
      {@const busy = changes.isSaving(id)}
      {@const url = assets.url('handout-images', handout.imagePath)}
      <div class="table-handouts-item">
        {#if heading}
          <FieldLabel as="p"><span>{heading.title} · <b>{heading.count}</b></span></FieldLabel>
        {/if}
        <button
          type="button"
          class="table-handouts-row"
          class:is-expanded={isExpanded}
          aria-expanded={isExpanded}
          data-testid="table-handouts-row"
          data-handout-id={id}
          data-seen={handout.isSeen}
          data-shown={isShown}
          onclick={() => toggleRow(id)}
        >
          <span class="table-handouts-picture">
            {#if url}<img src={url} alt="" />{:else}<Icon name="document" />{/if}
          </span>
          <span class="table-handouts-name">
            <b>{handout.title}</b>
            <span class:is-shown={isShown} data-testid="table-handouts-note">
              {isShown ? 'На столе у всех' : describe(handout)}
            </span>
          </span>
          <span class="table-handouts-chevron"><Icon name="chevron" /></span>
        </button>
        {#if isExpanded}
          <div class="table-handouts-actions">
            <SecondaryButton
              disabled={busy}
              aria-expanded={picker === 'readers'}
              data-testid="table-handouts-readers"
              onclick={() => togglePicker('readers')}
            >
              {activeOnly(handout.readers).length ? 'Изменить доступ' : 'Открыть игрокам'}
            </SecondaryButton>
            <SecondaryButton
              disabled={busy}
              aria-pressed={isShown}
              data-testid="table-handouts-show"
              onclick={() => toggleShowing(id, isShown)}
            >
              {isShown ? 'Убрать у всех' : 'Показать на столе'}
            </SecondaryButton>
            <SecondaryButton
              disabled={busy}
              aria-expanded={owner ? undefined : picker === 'owner'}
              data-testid="table-handouts-owner"
              onclick={() => (owner ? saveOwner(id, null) : togglePicker('owner'))}
            >
              {owner ? 'Забрать' : 'Дать игроку'}
            </SecondaryButton>
            {#if picker === 'readers'}
              <MaterialsRecipients
                title="Кому открыть"
                inline
                initial={activeOnly(handout.readers)}
                submitLabel={() => 'Сохранить доступ'}
                onsubmit={(ids) => saveReaders(id, ids)}
                onclose={() => (picker = null)}
              />
            {:else if picker === 'owner' && !owner}
              <MaterialsRecipients
                title="Кому дать"
                single
                inline
                initial={[]}
                submitLabel={() => 'Дать'}
                onsubmit={([chosen]) => saveOwner(id, chosen ?? null)}
                onclose={() => (picker = null)}
              />
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      <p class="table-handouts-empty" data-testid="table-handouts-empty">Находок пока нет</p>
    {/each}
    <SecondaryButton wide data-testid="table-handouts-create" onclick={openMaterials}>
      <Icon name="plus" />
      Создать в «Материалах»
    </SecondaryButton>
  {/if}
</section>

<style>
  .table-handouts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .table-handouts-item {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .table-handouts-item:not(:first-child) {
    > :global(.field-label) {
      margin-top: 12px;
    }
  }

  .table-handouts-row {
    min-height: 48px;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: 5px 8px 5px 6px;
    border: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text);
    cursor: pointer;
    text-align: left;
    transition: box-shadow 0.2s;
  }

  .table-handouts-row.is-expanded {
    box-shadow: inset 0 0 0 1px var(--cyan);

    .table-handouts-chevron {
      transform: rotate(180deg);
    }
  }

  .table-handouts-row:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .table-handouts-picture {
    width: 36px;
    height: 36px;
    display: grid;
    overflow: hidden;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--cyan-text);
    place-items: center;

    img {
      width: 36px;
      height: 36px;
      object-fit: cover;
    }
  }

  .table-handouts-name {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      font: 500 13px/1.2 var(--font-text);
    }

    span {
      color: var(--text-muted);
      font: 400 12px/1.2 var(--font-text);
    }

    .is-shown {
      color: var(--red-text);
    }
  }

  .table-handouts-chevron {
    display: flex;
    color: var(--text-muted);
    transition: transform 0.2s;
  }

  .table-handouts-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 8px;
    padding: 4px 0 8px;

    > :global(.materials-recipients) {
      width: 100%;
      margin: 0;
    }
  }

  .table-handouts-empty {
    margin: 0;
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
  }

  @media (hover: hover) {
    .table-handouts-row:hover {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }
</style>

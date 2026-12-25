<script lang="ts">
  // «Находки»: notes and things that the master hands out (docs/finds.md)
  import { untrack, type Snippet } from 'svelte'
  import { setHandoutOwner, setHandoutReaders, showHandoutOnTable, type Handout } from '../../repositories/handouts.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { OLD_FILE_WARNING } from './describe-error.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsBrowser from './MaterialsBrowser.svelte'
  import MaterialsHandoutForm from './MaterialsHandoutForm.svelte'
  import MaterialsHandoutView from './MaterialsHandoutView.svelte'
  import MaterialsImageViewer from './MaterialsImageViewer.svelte'
  import type { MaterialsItem } from './MaterialsList.svelte'
  import MaterialsRecipients from './MaterialsRecipients.svelte'
  import MaterialsTool from './MaterialsTool.svelte'
  import { renderMarkdownExcerpt } from './markdown.ts'
  import { MaterialsPanel } from './panel.svelte.ts'
  import { activeOnly, describeOwner, describeReaders, masterTags, playerTag } from './recipients.ts'

  interface Props {
    self: ProfileId
    guard: LeaveGuard
    assets: TableAssetUrls
    tabs: Snippet
  }
  let { self, guard, assets, tabs }: Props = $props()
  const isMaster = $derived(self === 'master')

  const panel = new MaterialsPanel(
    untrack(() => guard),
    handouts.reload,
  )
  const current = $derived(handouts.find(panel.id))
  const viewerOpen = $derived(panel.zoomed !== null && !!current?.imagePath)

  // The open choice of players: of the readers or of the owner, under the header or in the list
  let picker = $state.raw<{ kind: 'readers' | 'owner' | 'row'; id: string } | null>(null)

  $effect(() => {
    if (panel.zoomed !== null && !viewerOpen) panel.zoomed = null
  })

  // Another handout or the form takes the place of the one the choice was about
  $effect(() => {
    void panel.openings
    picker = null
  })

  $effect(() => {
    if (panel.mode === 'view' && current) handouts.markSeen(current)
  })

  const imageUrl = (handout: Handout | undefined) => assets.url('handout-images', handout?.imagePath)

  // Access and owner are saved apart: both can be changed one right after the other. The same choice waits for its save,
  // otherwise it would start from the old list.
  const isBusy = (id: string, change: 'readers' | 'owner') => panel.isSaving(id) || panel.isSaving(`${id} ${change}`)

  function togglePicker(kind: 'readers' | 'owner' | 'row', id: string) {
    if (isBusy(id, kind === 'owner' ? 'owner' : 'readers')) return
    picker = picker?.kind === kind && picker.id === id ? null : { kind, id }
  }
  const closePicker = () => (picker = null)

  function saveReaders(id: string, profileIds: ProfileId[]) {
    closePicker()
    void panel.apply(`${id} readers`, () => setHandoutReaders(supabase, id, profileIds))
  }

  function saveOwner(id: string, profileId: ProfileId | null) {
    closePicker()
    void panel.apply(`${id} owner`, () => setHandoutOwner(supabase, id, profileId))
  }

  function toggleShowing(id: string, isShown: boolean) {
    closePicker()
    if (handouts.table) void panel.apply(`${id} table`, () => showHandoutOnTable(supabase, isShown ? null : id))
  }

  function toItem(handout: Handout): MaterialsItem {
    const isOpen = activeOnly(handout.readers).length > 0
    const tag = playerTag(handout, self)
    return {
      id: handout.id,
      title: handout.title,
      url: imageUrl(handout),
      excerpt: handout.body ? renderMarkdownExcerpt(handout.body) : '',
      isOpen,
      isConcealed: !isOpen && !handout.owner,
      tags: isMaster ? masterTags(handout) : tag ? [tag] : [],
      isNew: handouts.fresh.includes(handout),
      eye: {
        label: 'Кому открыть',
        title: `${describeReaders(handout)}. Нажми, чтобы выбрать, кому открыть`,
        busy: isBusy(handout.id, 'readers'),
      },
    }
  }
</script>

{#snippet readersPicker(handout: Handout, inline: boolean)}
  <MaterialsRecipients
    title="Кому открыть"
    {inline}
    initial={activeOnly(handout.readers)}
    submitLabel={() => 'Сохранить доступ'}
    onsubmit={(ids) => saveReaders(handout.id, ids)}
    onclose={closePicker}
  />
{/snippet}

<MaterialsBrowser
  {isMaster}
  {panel}
  items={(handouts.data ?? []).map(toItem)}
  loaded={handouts.data !== null}
  failed={handouts.failed}
  texts={{
    loading: 'Загружаем находки…',
    error: 'Находки не загрузились',
    empty: isMaster ? 'Находок пока нет' : 'Здесь появится то, что ты найдёшь',
    emptyHint:
      isMaster && !isWindowTooSmall()
        ? 'Добавь первую: записку, фотографию или ключ. Игроки не увидят её, пока ты её не откроешь.'
        : undefined,
    add: 'Добавить находку',
    list: 'Все находки',
  }}
  emptyIcon="document"
  onpick={(id) => togglePicker('row', id)}
  onretry={handouts.retry}
  {tabs}
>
  {#snippet row(item)}
    {@const handout = picker?.kind === 'row' && picker.id === item.id && handouts.find(item.id)}
    {#if handout}{@render readersPicker(handout, true)}{/if}
  {/snippet}
  {#snippet tools()}
    {#if isMaster && current}
      {@const { id, owner } = current}
      {@const isOpen = activeOnly(current.readers).length > 0}
      {@const table = handouts.table}
      {@const isShown = table?.handoutId === id}
      <MaterialsTool
        icon={isOpen ? 'eye' : 'eye-off'}
        label="Кому открыть"
        lit={isOpen}
        title={describeReaders(current)}
        hint="Нажми, чтобы выбрать, кому открыть"
        busy={isBusy(id, 'readers')}
        expanded={picker?.kind === 'readers'}
        testId="materials-access"
        onpress={() => togglePicker('readers', id)}
      />
      {#if isWindowTooSmall()}
        <!-- Every player sees it at once, so a touch screen asks twice -->
        {#if isShown}
          <SecondaryButton
            disabled={panel.isSaving(`${id} table`)}
            data-testid="materials-show"
            data-lit="true"
            onclick={() => toggleShowing(id, isShown)}
          >
            Убрать у всех
          </SecondaryButton>
        {:else}
          <ConfirmButton
            ignoreDoubleTap
            tone="default"
            label={table ? 'На стол' : 'Нет сцены'}
            question="Точно всем?"
            disabled={!table || panel.isSaving(id) || panel.isSaving(`${id} table`)}
            data-testid="materials-show"
            data-lit="false"
            onconfirm={() => toggleShowing(id, isShown)}
          />
        {/if}
      {:else}
        <MaterialsTool
          icon="screen"
          label={isShown ? 'Убрать у всех' : 'Показать на столе'}
          lit={isShown}
          title={isShown ? 'На столе у всех' : table ? 'Показать на столе' : 'Сначала запусти сцену'}
          text={table && !isShown ? 'Откроется всем игрокам и останется у них' : undefined}
          hint={isShown ? 'Нажми, чтобы убрать у всех' : undefined}
          busy={!table || panel.isSaving(id) || panel.isSaving(`${id} table`)}
          testId="materials-show"
          onpress={() => toggleShowing(id, isShown)}
        />
      {/if}
      <MaterialsTool
        icon="backpack"
        label={owner ? 'У кого лежит' : 'Кому дать'}
        lit={owner !== null}
        title={describeOwner(owner)}
        hint={owner ? 'Нажми, чтобы передать или забрать' : 'Нажми, чтобы дать игроку'}
        busy={isBusy(id, 'owner')}
        expanded={picker?.kind === 'owner'}
        testId="materials-owner"
        onpress={() => togglePicker('owner', id)}
      />
      {#if picker?.kind === 'readers'}
        {@render readersPicker(current, false)}
      {:else if picker?.kind === 'owner'}
        <MaterialsRecipients
          title={owner ? 'У кого лежит' : 'Кому дать'}
          single
          initial={owner ? [owner] : []}
          submitLabel={([chosen]) => (owner && !chosen ? 'Забрать' : 'Дать')}
          onsubmit={([chosen]) => saveOwner(id, chosen ?? null)}
          onclose={closePicker}
        />
      {/if}
    {/if}
  {/snippet}
  {#snippet view()}
    {#if current}
      <MaterialsHandoutView
        handout={current}
        imageUrl={imageUrl(current)}
        tag={playerTag(current, self)}
        {isMaster}
        isOwn={current.owner === self}
        {panel}
        isBusy={isBusy(current.id, 'readers') || isBusy(current.id, 'owner')}
      />
    {/if}
  {/snippet}
  {#snippet form()}
    <MaterialsHandoutForm
      initial={current}
      handout={current}
      isOnTable={!!current && handouts.table?.handoutId === current.id}
      {guard}
      {assets}
      onsaved={async (id, hasLeftover) => {
        await handouts.reload()
        panel.id = id
        if (hasLeftover) panel.warnAfterForm(OLD_FILE_WARNING)
      }}
      onclose={panel.finish}
    />
  {/snippet}
</MaterialsBrowser>

{#if viewerOpen && current}
  <MaterialsImageViewer
    title="Находки"
    images={[{ key: current.id, url: imageUrl(current), caption: current.title, note: current.caption }]}
    current={current.id}
    onclose={() => (panel.zoomed = null)}
  />
{/if}

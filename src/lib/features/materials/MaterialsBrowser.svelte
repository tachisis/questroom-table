<script lang="ts">
  // The common shape of «Локации», «Находки» and «Мир»: cards while nothing is open; then what is open, or its form, takes
  // the main block, and the list moves to the right (docs/materials.md, sections 2 and 3)
  import { tick, untrack, type Snippet } from 'svelte'
  import Icon, { type IconName } from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import RevealButton from '../../ui/RevealButton.svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { useCompactSteps } from '../compact/compact-nav.svelte.ts'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import MaterialsCard from './MaterialsCard.svelte'
  import MaterialsList, { isConcealed, type MaterialsItem } from './MaterialsList.svelte'
  import MaterialsListState from './MaterialsListState.svelte'
  import MaterialsTool from './MaterialsTool.svelte'
  import type { MaterialsPanel } from './panel.svelte.ts'

  interface Props {
    isMaster: boolean
    panel: MaterialsPanel
    items: MaterialsItem[]
    loaded: boolean
    failed: boolean
    texts: {
      loading: string
      error: string
      empty: string
      emptyHint?: string
      add: string
      list: string
    }
    emptyIcon: IconName
    // What players see of the open one, for the tooltip of the eye
    accessText?: string
    // The eye is a switch: saves the new value. Without it the eye calls onpick.
    onaccess?: (id: string, isOpen: boolean) => Promise<void>
    // The eye of the list opens a choice of players, which `row` shows
    onpick?: (id: string) => void
    row?: Snippet<[MaterialsItem]>
    // Buttons of the header instead of the eye
    tools?: Snippet
    onretry: () => void
    tabs: Snippet
    view: Snippet
    form: Snippet
  }
  let {
    isMaster,
    panel,
    items,
    loaded,
    failed,
    texts,
    emptyIcon,
    accessText,
    onaccess,
    onpick,
    row,
    tools,
    onretry,
    tabs,
    view,
    form,
  }: Props = $props()

  // On a smartphone the master reads and opens to players, editing is for a big window (docs/smartphone.md)
  const isCompact = $derived(isWindowTooSmall())
  const canEdit = $derived(isMaster && !isCompact)
  const current = $derived(items.find((item) => item.id === panel.id))
  // What the master closed or removed takes its view with it
  const isViewing = $derived(panel.mode === 'view' && !!current)
  const isReading = $derived(panel.mode === 'form' || isViewing)
  let main = $state<HTMLElement>()

  // On a smartphone what is open takes the place of the cards, and «Back» returns to them (docs/smartphone.md)
  useCompactSteps(
    () => isCompact,
    () => (isReading ? (panel.zoomed !== null ? 2 : 1) : 0),
    () => {
      if (panel.zoomed !== null) panel.zoomed = null
      else panel.close()
    },
  )

  $effect(() => {
    // Opened again later, it must not bring the view back
    if (panel.mode === 'view' && loaded && !current) untrack(panel.close)
  })

  // The pressed card or button is often gone after a change of the main block, and the focus with it: it goes
  // to the heading or back to the card. A form always takes it, also from «+» of the list, which stays.
  let shownId: string | null = null
  let hasOpened = false
  $effect(() => {
    void panel.openings
    const { mode, id } = untrack(() => ({ mode: panel.mode, id: panel.id }))
    const previousId = shownId
    shownId = id
    if (!mode && !hasOpened) return
    hasOpened = true
    void tick().then(() => {
      if (mode !== 'form' && document.activeElement && document.activeElement !== document.body) return
      const target =
        mode === 'view'
          ? main?.querySelector<HTMLElement>('#materials-view-title')
          : mode === 'form'
            ? main?.querySelector<HTMLElement>('form input')
            : // A new one that was not saved has no card: back to the button that adds
              (main?.querySelector<HTMLElement>(`[data-item-id="${previousId}"]`) ??
              main?.querySelector<HTMLElement>('.primary-button'))
      target?.focus()
    })
  })

  function toggleAccess(item: MaterialsItem) {
    const { id, isOpen } = item
    if (onaccess) void panel.apply(id, () => onaccess(id, !isOpen))
    else onpick?.(id)
  }
</script>

{#snippet addButton()}
  <PrimaryButton size="small" data-testid="materials-add" onclick={panel.add}>
    <Icon name="plus" /><span>{texts.add}</span>
  </PrimaryButton>
{/snippet}

<div class="materials-pane" bind:this={main}>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    {@render tabs()}
    {#if isReading}
      <div class="materials-tools">
        {#if isViewing}{@render tools?.()}{/if}
        {#if isMaster && isViewing && current}
          {#if onaccess && isCompact}
            <RevealButton
              isOpen={current.isOpen}
              busy={panel.isSaving(current.id)}
              testId="materials-access"
              onpress={() => toggleAccess(current)}
            />
          {:else if onaccess}
            <MaterialsTool
              icon={current.isOpen ? 'eye' : 'eye-off'}
              label={current.isOpen ? 'Скрыть от игроков' : 'Открыть игрокам'}
              lit={current.isOpen}
              title={current.isOpen ? 'Открыта игрокам' : 'Скрыта от игроков'}
              text={accessText}
              hint={current.isOpen ? 'Нажми, чтобы скрыть' : 'Нажми, чтобы открыть'}
              busy={panel.isSaving(current.id)}
              testId="materials-access"
              onpress={() => toggleAccess(current)}
            />
          {/if}
          {#if canEdit}
            <IconButton
              icon="edit"
              label="Редактировать"
              data-testid="materials-edit"
              onclick={() => panel.edit(current.id)}
            />
          {/if}
        {/if}
        <IconButton icon="close" label="Закрыть" data-testid="materials-close" onclick={panel.close} />
      </div>
    {:else if canEdit && items.length}
      {@render addButton()}
    {/if}
  </header>
  {#if panel.error}
    <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-view-message">
      {panel.error}
    </StatusMessage>
  {/if}
  <!-- What the tooltip of the eye says in a big window -->
  {#if isMaster && isCompact && isViewing && accessText}
    <StatusMessage data-testid="materials-access-note">{accessText}</StatusMessage>
  {/if}
  <MaterialsListState
    loadingText={texts.loading}
    errorTitle={texts.error}
    emptyTitle={texts.empty}
    emptyText={texts.emptyHint}
    {loaded}
    {failed}
    empty={!items.length && !isReading}
    action={canEdit ? addButton : undefined}
    {onretry}
  >
    {#if panel.mode === 'form'}
      {#key panel.openings}{@render form()}{/key}
    {:else if isViewing}
      <!-- The scroll and the armed «Точно удалить?» belong to one item -->
      {#key panel.id}{@render view()}{/key}
    {:else}
      <div class="materials-grid" data-testid="materials-cards">
        {#each items as item (item.id)}
          <MaterialsCard
            title={item.title}
            url={item.url}
            excerpt={item.excerpt}
            {emptyIcon}
            concealed={isMaster && isConcealed(item)}
            tags={item.tags}
            isNew={item.isNew}
            data-testid="materials-card"
            data-item-id={item.id}
            data-open={item.isOpen}
            onclick={() => panel.view(item.id)}
          />
        {/each}
      </div>
    {/if}
  </MaterialsListState>
</div>

{#if isReading && items.length}
  <MaterialsList
    title={texts.list}
    addLabel={texts.add}
    {items}
    selectedId={panel.id}
    {emptyIcon}
    {isMaster}
    isSaving={panel.isSaving}
    onselect={(id) => {
      if (id !== panel.id) panel.view(id)
    }}
    onaccess={toggleAccess}
    onadd={panel.add}
    {row}
  />
{/if}

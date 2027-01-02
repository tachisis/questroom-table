<script lang="ts">
  // «Игроки»: the master adds, changes, removes and returns players (docs/players.md).
  // Panes, the list states and the question about unsaved edits are those of «Материалы».
  import { onMount, untrack } from 'svelte'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { listPlayers, type Player } from '../../repositories/players.ts'
  import { router } from '../../router/router.svelte.ts'
  import { presence } from '../../stores/presence.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { createReloader } from '../../stores/reloader.ts'
  import { supabase } from '../../supabase/client.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import ProfileIcon from '../../ui/ProfileIcon.svelte'
  import { PROFILE_ICONS } from '../../ui/profile-icons.ts'
  import { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import LeaveDialog from '../../ui/LeaveDialog.svelte'
  import MaterialsListState from '../materials/MaterialsListState.svelte'
  import '../materials/materials.css'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { openViewAs } from '../../view-as/view-as.ts'
  import { MAX_PLAYERS } from './player-form.ts'
  import PlayersCard from './PlayersCard.svelte'
  import PlayersCreated from './PlayersCreated.svelte'
  import PlayersForm from './PlayersForm.svelte'
  import PlayersRemoved from './PlayersRemoved.svelte'

  type Panel =
    | { mode: 'new' }
    | { mode: 'created'; id: ProfileId; name: string; password: string }
    // The form of an active player or the panel of a removed one: the state of the player decides
    | { mode: 'player'; id: ProfileId; notice?: string; notBlocked?: boolean }

  let list = $state.raw<Player[] | null>(null)
  let failed = $state(false)
  let panel = $state.raw<Panel | null>(null)
  const guard = new LeaveGuard()
  const assets = new TableAssetUrls()

  const active = $derived((list ?? []).filter((player) => !player.archivedAt))
  const removed = $derived((list ?? []).filter((player) => player.archivedAt))
  const isFull = $derived(active.length >= MAX_PLAYERS)
  const selectedId = $derived(panel && panel.mode !== 'new' ? panel.id : null)
  const current = $derived(panel?.mode === 'player' ? list?.find((player) => player.id === selectedId) : undefined)

  const reloader = createReloader(
    () => listPlayers(supabase),
    (players) => {
      list = players
      failed = false
    },
    (error) => {
      console.error(error)
      failed = true
    },
    () => 'players',
  )

  // The list of the whole site is read again at every signal of the database, and this one follows it
  $effect(() => {
    void profiles.participants
    untrack(() => void reloader.reload())
  })

  $effect(() => guard.resume())

  onMount(() => {
    router.setBeforeLeaveGuard(guard.allows)
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.isUnsaved) event.preventDefault()
    }
    window.addEventListener('beforeunload', askBeforeUnload)
    return () => {
      router.setBeforeLeaveGuard(null)
      window.removeEventListener('beforeunload', askBeforeUnload)
      reloader.dispose()
      assets.dispose()
    }
  })

  const openPanel = (next: Panel | null) => guard.leave(() => (panel = next))
  const openPlayer = (player: Player) => {
    if (selectedId !== player.id || panel?.mode !== 'player') openPanel({ mode: 'player', id: player.id })
  }
  const showDate = (date: string) =>
    new Date(date).toLocaleDateString('ru', {
      day: 'numeric',
      month: 'long',
      year: new Date(date).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    })
</script>

{#snippet addButton()}
  <PrimaryButton
    size="small"
    data-testid="players-add"
    disabled={isFull}
    onclick={() => {
      if (panel?.mode !== 'new') openPanel({ mode: 'new' })
    }}
  >
    <Icon name="plus" /><span>Добавить игрока</span>
  </PrimaryButton>
{/snippet}

<section class="materials-screen" aria-labelledby="players-heading" data-testid="players-screen">
  <div class="materials-pane">
    <span class="iridescent-border" aria-hidden="true"></span>
    <header class="materials-head">
      <BlockTitle as="h1" id="players-heading" data-testid="players-count" data-count={active.length}>
        Игроки{#if list}&nbsp;· {active.length} из {MAX_PLAYERS}{/if}
      </BlockTitle>
      {#if list?.length}{@render addButton()}{/if}
    </header>
    {#if isFull}
      <NoticeBox tone="info" data-testid="players-full">
        За столом нет свободных мест: одновременно играют не больше восьми человек. Чтобы добавить нового игрока,
        сначала убери кого-нибудь из игры.
      </NoticeBox>
    {/if}
    <MaterialsListState
      loadingText="Загружаем игроков…"
      errorTitle="Игроки не загрузились"
      emptyTitle="Игроков пока нет"
      emptyText="Добавь первого и передай ему пароль."
      loaded={list !== null}
      {failed}
      empty={list?.length === 0}
      action={addButton}
      onretry={() => {
        failed = false
        void reloader.reload()
      }}
    >
      <div class="players-list">
        <div class="players-grid" data-testid="players-cards">
          {#each active as player (player.id)}
            <PlayersCard
              {player}
              portraitUrl={assets.url('portraits', player.portraitPath)}
              online={presence.online.includes(player.id)}
              selected={selectedId === player.id}
              data-testid="players-card"
              data-profile-id={player.id}
              data-status={presence.online.includes(player.id) ? 'online' : 'offline'}
              onclick={() => openPlayer(player)}
              onview={() => openViewAs(player.id)}
            />
          {/each}
        </div>
        {#if removed.length}
          <div class="players-removed">
            <FieldLabel as="h2"><span>Убраны из игры · <b>{removed.length}</b></span></FieldLabel>
            <ul>
              {#each removed as player (player.id)}
                <li>
                  <button
                    class="players-removed-row"
                    class:is-selected={selectedId === player.id}
                    type="button"
                    aria-pressed={selectedId === player.id}
                    data-testid="players-removed-row"
                    data-profile-id={player.id}
                    onclick={() => openPlayer(player)}
                  >
                    <ProfileIcon icon={player.icon} svg={player.iconSvg} />
                    <b>{player.name}</b>
                    <span>с {showDate(player.archivedAt ?? '')}</span>
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    </MaterialsListState>
  </div>

  {#key panel}
    {#if panel?.mode === 'created'}
      <PlayersCreated id={panel.id} name={panel.name} password={panel.password} onclose={() => (panel = null)} />
    {:else if current?.archivedAt}
      {@const { id, notBlocked } = panel as Extract<Panel, { mode: 'player' }>}
      <PlayersRemoved
        player={current}
        date={showDate(current.archivedAt)}
        {isFull}
        {notBlocked}
        {guard}
        reload={reloader.reload}
        onblocked={() => (panel = { mode: 'player', id })}
        onrestored={(newIcon) =>
          (panel = newIcon
            ? {
                mode: 'player',
                id,
                notice: `Прежнюю иконку занял другой игрок. Новая: ${PROFILE_ICONS[newIcon]?.label ?? newIcon}.`,
              }
            : null)}
        onclose={() => openPanel(null)}
      />
    {:else if panel?.mode === 'new' || (panel?.mode === 'player' && current)}
      <PlayersForm
        player={current ?? null}
        {active}
        {removed}
        notice={panel.mode === 'player' ? panel.notice : undefined}
        {guard}
        reload={reloader.reload}
        oncreated={(created) => (panel = { mode: 'created', ...created })}
        onremoved={(notBlocked) => {
          panel = notBlocked && current ? { mode: 'player', id: current.id, notBlocked } : null
        }}
        onclose={() => openPanel(null)}
      />
    {/if}
  {/key}
  {#if guard.pending}<LeaveDialog
      text="Тексты в форме изменились. Сохранить их?"
      saving={guard.saving}
      onsave={() => void guard.save()}
      ondiscard={() => guard.discard()}
      onstay={() => guard.stay()}
    />{/if}
</section>

<style>
  .players-list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 24px;
    margin: -4px;
    padding: 4px;
    overflow: hidden auto;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .players-grid {
    flex: none;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 16px;
  }

  .players-removed {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
      gap: 12px 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  }

  .players-removed-row {
    width: 100%;
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border: 0;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-muted);
    cursor: pointer;
    text-align: left;
    transition: box-shadow 0.2s;

    :global(.profile-icon),
    :global(.icon) {
      width: 20px;
      height: 20px;
    }

    b {
      color: var(--text-2);
      font: 500 16px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    > span:last-child {
      margin-left: auto;
      font: 400 13px/1.3 var(--font-text);
    }
  }

  .players-removed-row:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .players-removed-row.is-selected {
    box-shadow: inset 0 0 0 2px var(--red);
  }

  @media (hover: hover) {
    .players-removed-row:hover:not(.is-selected) {
      box-shadow: inset 0 0 0 1px var(--cyan);
    }
  }
</style>

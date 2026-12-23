<script lang="ts">
  // A player removed from the game: what is kept, and the way back (docs/players.md, section 5)
  import { archivePlayer, listPlayers, restorePlayer, type Player } from '../../repositories/players.ts'
  import { supabase } from '../../supabase/client.ts'
  import { AppError } from '../../supabase/errors.ts'
  import IconButton from '../../ui/IconButton.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { PLAYER_ICONS } from '../../ui/profile-icons.ts'
  import type { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import { describePlayerError } from './player-form.ts'

  interface Props {
    player: Player
    // When the player was removed: «20 декабря»
    date: string
    isFull: boolean
    // The data is closed, but Auth would still accept the password
    notBlocked?: boolean
    guard: LeaveGuard
    reload: () => Promise<void>
    onblocked: () => void
    // newIcon: somebody else has taken the old one
    onrestored: (newIcon: string | null) => void
    onclose: () => void
  }
  let { player, date, isFull, notBlocked = false, guard, reload, onblocked, onrestored, onclose }: Props = $props()

  let busy = $state(false)
  let error = $state('')

  $effect(() =>
    guard.watch({
      isBusy: () => busy,
      isDirty: () => false,
      errors: () => [error],
      save: async () => true,
      discard: () => {},
    }),
  )

  async function restore() {
    busy = true
    error = ''
    let newIcon: string | null = null
    try {
      newIcon = await restorePlayer(supabase, player.id, PLAYER_ICONS)
    } catch (cause) {
      console.error(cause)
      // Without an answer the player may be back: the list tells
      const players =
        cause instanceof AppError && cause.kind === 'network' ? await listPlayers(supabase).catch(() => []) : []
      const returned = players.find((other) => other.id === player.id && !other.archivedAt)
      if (!returned) {
        error = describePlayerError(cause)
        void reload()
        busy = false
        return
      }
      if (returned.icon !== player.icon) newIcon = returned.icon
    }
    await reload()
    busy = false
    onrestored(newIcon)
  }

  async function finishBlocking() {
    busy = true
    error = ''
    try {
      await archivePlayer(supabase, player.id)
      onblocked()
    } catch (cause) {
      console.error(cause)
      error = describePlayerError(cause)
    } finally {
      busy = false
    }
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="players-removed-title"
  data-testid="players-removed"
  data-profile-id={player.id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <h2 class="materials-title" id="players-removed-title">{player.name}</h2>
    <IconButton icon="close" label="Закрыть" data-testid="players-close" onclick={onclose} />
  </header>
  <div class="materials-scroll players-removed-body">
    <p>
      В игре не участвует с {date}. Войти не может, на столе и в списках его нет. Персонаж, заметки, броски и переписка
      сохранены.
    </p>
    {#if notBlocked}
      <NoticeBox data-testid="players-not-blocked">
        {describePlayerError(new AppError('server', 'PLAYER_NOT_BLOCKED'))}
        {#snippet actions()}
          <SecondaryButton data-testid="players-block" disabled={busy} onclick={() => void finishBlocking()}>
            Закончить
          </SecondaryButton>
        {/snippet}
      </NoticeBox>
    {/if}
    {#if isFull}
      <StatusMessage icon="info" data-testid="players-no-seat">
        Вернуть нельзя, пока за столом нет свободного места.
      </StatusMessage>
    {/if}
    <PrimaryButton size="small" data-testid="players-restore" disabled={isFull || busy} onclick={() => void restore()}>
      <span>{busy ? 'Подожди…' : 'Вернуть в игру'}</span>
    </PrimaryButton>
    <StatusMessage>Пароль останется прежним, место в списках будет последним.</StatusMessage>
    {#if error}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="players-removed-error">{error}</StatusMessage>
    {/if}
  </div>
</aside>

<style>
  .players-removed-body {
    align-items: flex-start;

    p {
      margin: 0;
    }
  }
</style>

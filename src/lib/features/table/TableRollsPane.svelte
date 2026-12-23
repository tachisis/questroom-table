<script lang="ts" module>
  import type { RollLabel } from '../../repositories/game-table.ts'

  // What the die is thrown for; fixed at the moment of the throw
  export interface Throw {
    label: RollLabel | null
    requestId: string | null
    hidden: boolean
  }
</script>

<script lang="ts">
  // Right pane: what the roll is for, the d20 button, the master's requests and hidden rolls, the latest result and
  // the log. Behaviour: docs/rolls.md
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CornerFrame from '../../ui/CornerFrame.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import Pill from '../../ui/Pill.svelte'
  import PillList from '../../ui/PillList.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TableRollLabelField from './TableRollLabelField.svelte'
  import TableRollLog from './TableRollLog.svelte'
  import TableRollRequestForm from './TableRollRequestForm.svelte'
  import { ROLL_MARK_LABELS, rollMark } from './dice.ts'
  import { formatRollLabel, formatRollTime } from './format.ts'

  interface Props {
    profileId: ProfileId
    // The own die is in the air: the result shows a dash
    rolling: boolean
    // The own die is on the table: the button waits until it disappears
    busy: boolean
    // Somebody else's die is in the air: its result is not shown yet
    fallingRollId?: string
    onroll: (thrown: Throw) => void
  }

  let { profileId, rolling, busy, fallingRollId, onroll }: Props = $props()
  const isMaster = $derived(profileId === 'master')
  const rolls = $derived(gameTable.rollLog.filter((roll) => roll.id !== fallingRollId))
  const last = $derived(rolls[0])
  const lastMark = $derived(last && !rolling ? rollMark(last.value) : undefined)
  const lastLabel = $derived(last && !rolling ? formatRollLabel(last) : '')
  // A player has one open request at most
  const request = $derived(isMaster ? undefined : gameTable.rollRequests[0])

  let label = $state<RollLabel | null>(null)
  // A new number clears the label field, so that the label does not stick to the next roll
  let throwCount = $state(0)
  let requestFormOpen = $state(false)

  // A request takes the place of the label field, and the field comes back empty
  $effect(() => {
    if (request) label = null
  })

  function throwDie(hidden: boolean) {
    onroll({
      label: request ? { text: request.label, stat: request.stat as RollLabel['stat'] } : label,
      requestId: request?.id ?? null,
      hidden,
    })
    label = null
    throwCount += 1
  }

  // A table left open overnight must not call yesterday's rolls «Сегодня»
  let now = $state(new Date())
  $effect(() => {
    void gameTable.rollLog
    now = new Date()
  })
  $effect(() => {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const timer = setTimeout(() => (now = new Date()), midnight.getTime() - now.getTime())
    return () => clearTimeout(timer)
  })
</script>

<aside class="table-pane rolls-pane" class:has-request={!!request} aria-label="Броски" data-testid="rolls-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  {#if request}
    <div class="rolls-request" role="status" data-testid="roll-request">
      <FieldLabel as="p" tone="alert"><span>Мастер просит бросок</span></FieldLabel>
      <p>{request.label}</p>
    </div>
  {:else}
    {#key throwCount}
      <TableRollLabelField emptyLabel="На что бросаешь?" disabled={busy} onchange={(value) => (label = value)} />
    {/key}
  {/if}
  <PrimaryButton disabled={busy} onclick={() => throwDie(false)} data-testid="roll-button">
    {#if !request}<Icon name="d20" />{/if}
    <span class="rolls-button-text">
      {busy ? 'Бросок…' : request ? `Бросить: ${request.label}` : 'Бросить d20'}
    </span>
  </PrimaryButton>

  {#if isMaster}
    <div class="rolls-master-actions">
      <SecondaryButton
        disabled={busy}
        title="Скрытый бросок: результат увидишь только ты"
        onclick={() => throwDie(true)}
        data-testid="hidden-roll-button"
      >
        <Icon name="eye-off" />
        Скрытый
      </SecondaryButton>
      <SecondaryButton
        aria-expanded={requestFormOpen}
        title="Запросить бросок у игроков"
        onclick={() => (requestFormOpen = !requestFormOpen)}
        data-testid="roll-request-open"
      >
        Запросить
      </SecondaryButton>
    </div>
  {/if}

  {#if isMaster && gameTable.rollRequests.length}
    <div class="rolls-waiting" data-testid="roll-requests">
      <div class="rolls-waiting-header">
        <FieldLabel as="p"><span>Ждём · <b>{gameTable.rollRequests.length}</b></span></FieldLabel>
        {#if gameTable.rollRequests.length > 1}
          <SecondaryButton
            onclick={() => void gameTable.cancelRollRequests(gameTable.rollRequests.map(({ id }) => id))}
            data-testid="roll-request-cancel-all"
          >
            Отменить все
          </SecondaryButton>
        {/if}
      </div>
      <div class="rolls-waiting-list table-scroll">
        <PillList>
          {#each gameTable.rollRequests as { id, profile_id, label: text } (id)}
            <Pill
              title="{profiles.nameOf(profile_id)} · {text}"
              data-testid="roll-request-pill"
              data-profile-id={profile_id}
              remove={{
                label: `Отменить запрос: ${profiles.nameOf(profile_id)}`,
                onclick: () => void gameTable.cancelRollRequests([id]),
                testId: 'roll-request-cancel',
              }}
            >
              {profiles.nameOf(profile_id)} · {text}
            </Pill>
          {/each}
        </PillList>
      </div>
    </div>
  {/if}

  {#if isMaster && requestFormOpen}
    <TableRollRequestForm onclose={() => (requestFormOpen = false)} />
  {:else}
    <BlockTitle>Результат броска</BlockTitle>
    <div
      class="rolls-result"
      class:is-waiting={rolling || !last}
      data-mark={lastMark}
      aria-live="polite"
      data-testid="roll-result"
    >
      <CornerFrame tone="red-dim" />
      {#if rolling}
        <p class="rolls-result-value">—</p>
        <p class="rolls-result-caption">d20 · ожидание броска</p>
      {:else if last}
        {#if lastLabel}
          <p class="rolls-result-label" title={lastLabel} data-testid="roll-result-label">{lastLabel}</p>
        {/if}
        <p class="rolls-result-value" data-testid="roll-result-value">{last.value}</p>
        {#if lastMark}<p class="rolls-result-mark">{ROLL_MARK_LABELS[lastMark]}</p>{/if}
        <p class="rolls-result-caption">
          {#if last.hidden}
            скрытый
          {:else}
            d20 · <b class:is-self={last.profile_id === profileId}>{profiles.nameOf(last.profile_id)}</b>
          {/if}
          · {formatRollTime(last.created_at, now)}
        </p>
      {:else}
        <p class="rolls-result-value">—</p>
        <p class="rolls-result-caption">d20 · бросков пока нет</p>
      {/if}
    </div>

    <TableRollLog {rolls} {profileId} {now} />
  {/if}
</aside>

<style>
  .rolls-pane {
    > :global(.primary-button) {
      flex: none;
      letter-spacing: 0.16em;
    }
  }

  /* «Бросить: подпись» needs all the width */
  .rolls-pane.has-request {
    > :global(.primary-button) {
      padding: 0 12px;
      letter-spacing: 0.02em;
    }
  }

  /* a long label is cut on the button and shown in full in the block above it */
  .rolls-button-text {
    min-width: 0;
    overflow: hidden;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rolls-request {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);

    p {
      margin: 0;
      color: var(--text-strong);
      font: 500 16px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      overflow-wrap: anywhere;
    }
  }

  .rolls-master-actions {
    flex: none;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .rolls-waiting {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .rolls-waiting-header {
    min-height: 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .rolls-waiting-list {
    max-height: 72px;
  }

  .rolls-result {
    position: relative;

    /* room for the label and the mark of 1 and 20, so the log below does not jump */
    min-height: 184px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }

  .rolls-result-label {
    max-width: 100%;
    overflow: hidden;
    margin: 0;
    color: var(--text);
    font: 400 13px/1.2 var(--font-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rolls-result-value {
    margin: 0;
    color: var(--red-mid);
    font: 600 72px/1 var(--font-display);
    text-shadow: 0 0 18px color-mix(in srgb, var(--red-glow) 40%, transparent);
  }

  .rolls-result[data-mark='success'] {
    .rolls-result-value {
      color: var(--cyan);
      text-shadow: 0 0 18px color-mix(in srgb, var(--cyan) 40%, transparent);
    }

    .rolls-result-mark {
      color: var(--cyan-text);
    }
  }

  .rolls-result-mark {
    margin: 0;
    color: var(--red-text);
    font: 600 12px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .rolls-result.is-waiting {
    .rolls-result-value {
      color: var(--line);
      text-shadow: none;
    }
  }

  .rolls-result-caption {
    max-width: 100%;
    overflow: hidden;
    margin: 0;
    color: var(--text-2);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;

    b {
      color: var(--red-text);
      font-weight: 500;
    }

    b.is-self {
      color: var(--cyan-text);
    }
  }

  /* a low window: the log keeps a few rows even with the master's tools above it */
  @media (height <= 800px) {
    .rolls-pane {
      gap: 12px;

      > :global(.block-title) {
        display: none;
      }
    }

    .rolls-waiting-list {
      max-height: 32px;
    }

    .rolls-result {
      min-height: 128px;
      gap: 6px;
      padding: 10px 16px;
    }

    .rolls-result-value {
      font-size: 48px;
    }
  }
</style>

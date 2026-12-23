<script lang="ts">
  // Right pane: the d20 button, the latest result and the shared roll log
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { ROLL_LOG_LIMIT } from '../../repositories/game-table.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CornerFrame from '../../ui/CornerFrame.svelte'
  import Icon from '../../ui/Icon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import { ROLL_MARK_LABELS, rollMark } from './dice.ts'
  import { formatClock, formatRollTime, groupByDay } from './format.ts'

  interface Props {
    profileId: ProfileId
    // The die is in the air: the result shows a dash
    rolling: boolean
    // The die is on the table: the button waits until it disappears
    busy: boolean
    onroll: () => void
  }

  let { profileId, rolling, busy, onroll }: Props = $props()
  const last = $derived(gameTable.rolls[0])
  const lastMark = $derived(last && !rolling ? rollMark(last.value) : undefined)

  // A table left open overnight must not call yesterday's rolls «Сегодня»
  let now = $state(new Date())
  $effect(() => {
    void gameTable.rolls
    now = new Date()
  })
  $effect(() => {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const timer = setTimeout(() => (now = new Date()), midnight.getTime() - now.getTime())
    return () => clearTimeout(timer)
  })
  const days = $derived(groupByDay(gameTable.rolls, now))
</script>

<aside class="table-pane rolls-pane" aria-label="Броски" data-testid="rolls-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <PrimaryButton disabled={busy} onclick={onroll} data-testid="roll-button">
    <Icon name="d20" />
    <span>{busy ? 'Бросок…' : 'Бросить d20'}</span>
  </PrimaryButton>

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
      <p class="rolls-result-value" data-testid="roll-result-value">{last.value}</p>
      {#if lastMark}<p class="rolls-result-mark">{ROLL_MARK_LABELS[lastMark]}</p>{/if}
      <p class="rolls-result-caption">
        d20 · <b class:is-self={last.profile_id === profileId}>{profiles.nameOf(last.profile_id)}</b> · {formatRollTime(
          last.created_at,
          now,
        )}
      </p>
    {:else}
      <p class="rolls-result-value">—</p>
      <p class="rolls-result-caption">d20 · бросков пока нет</p>
    {/if}
  </div>

  <div class="rolls-log">
    <h3 class="rolls-log-title">
      <Icon name="log" />
      Журнал бросков<span>{gameTable.rolls.length} / {ROLL_LOG_LIMIT}</span>
    </h3>
    <div
      class="rolls-log-list table-scroll"
      role="group"
      aria-label="Журнал бросков, новые сверху"
      data-testid="roll-log"
      data-loaded={gameTable.rollsLoaded}
    >
      <!-- No key: rolls out of order would give two groups of one day, and a repeated key breaks the page -->
      {#each days as group}
        <section aria-label={group.day}>
          <h4 class="rolls-log-day" data-testid="roll-log-day">{group.day}</h4>
          <ol class="rolls-log-rows">
            {#each group.items as roll (roll.id)}
              {@const mark = rollMark(roll.value)}
              <li
                class="rolls-log-item"
                class:is-last={roll === last}
                data-profile-id={roll.profile_id}
                data-roll-id={roll.id}
              >
                <span class="rolls-log-time">{formatClock(roll.created_at)}</span>
                <span class="rolls-log-entry">
                  <b class:is-master={roll.profile_id === 'master'} class:is-self={roll.profile_id === profileId}>
                    {profiles.nameOf(roll.profile_id)}
                  </b>
                  <i>→</i>
                  <span
                    class="rolls-log-value"
                    data-testid="roll-log-value"
                    data-mark={mark}
                    title={mark && ROLL_MARK_LABELS[mark]}
                  >
                    {roll.value}
                  </span>
                </span>
              </li>
            {/each}
          </ol>
        </section>
      {/each}
    </div>
  </div>
</aside>

<style>
  .rolls-pane {
    > :global(.primary-button) {
      flex: none;
      letter-spacing: 0.16em;
    }
  }

  .rolls-result {
    position: relative;

    /* room for the mark of 1 and 20, so the log below does not jump */
    min-height: 164px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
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

  .rolls-log {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }

  .rolls-log-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    :global(.icon) {
      width: 14px;
      height: 14px;
    }

    span {
      margin-left: auto;
    }
  }

  .rolls-log-list {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;

    /* the last row can be scrolled out from under the folded phone notification */
    padding-bottom: 36px;
  }

  .rolls-log-day {
    flex: none;
    margin: 0;
    padding: 6px 8px;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .rolls-log-rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rolls-log-item {
    min-height: 28px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 8px;
    border-radius: var(--radius-xs);
    font: 400 13px/1 var(--font-mono);
    white-space: nowrap;
  }

  .rolls-log-item.is-last {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red-mid);

    .rolls-log-time {
      color: var(--text);
    }
  }

  .rolls-log-time {
    color: var(--text-muted);
  }

  .rolls-log-entry {
    min-width: 0;
    overflow: hidden;
    padding: 4px 0;
    color: var(--text);
    font-weight: 600;
    text-overflow: ellipsis;

    b {
      font-weight: 600;
    }

    b.is-master {
      color: var(--text-master);
    }

    b.is-self {
      color: var(--cyan-text);
    }

    i {
      color: var(--text-muted);
      font-style: normal;
      font-weight: 400;
    }
  }

  .rolls-log-value[data-mark] {
    padding: 2px 6px;
    border-radius: var(--radius-xs);
    background: var(--red-deep);
    color: var(--text-strong);
  }

  .rolls-log-value[data-mark='success'] {
    background: var(--cyan);
    color: var(--bg);
  }
</style>

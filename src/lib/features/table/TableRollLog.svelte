<script lang="ts">
  // The shared roll log; the master also finds their hidden rolls here and can reveal them
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { ROLL_LOG_LIMIT } from '../../repositories/game-table.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import { gameTable, type LogRoll } from '../../stores/game-table.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { ROLL_MARK_LABELS, rollMark } from './dice.ts'
  import { formatClock, formatRollLabel, groupByDay } from './format.ts'

  interface Props {
    rolls: LogRoll[]
    profileId: ProfileId
    now: Date
  }

  let { rolls, profileId, now }: Props = $props()
  const days = $derived(groupByDay(rolls, now))
  const sharedCount = $derived(rolls.filter((roll) => !roll.hidden && !roll.waiting).length)
</script>

{#snippet rollValue(roll: LogRoll)}
  {@const mark = rollMark(roll.value)}
  <i>→</i>
  <span class="rolls-log-value" data-testid="roll-log-value" data-mark={mark} title={mark && ROLL_MARK_LABELS[mark]}>
    {roll.value}
  </span>
{/snippet}

<div class="rolls-log">
  <h3 class="rolls-log-title">
    <Icon name="log" />
    Журнал бросков{#if gameTable.rollsLoaded || !auth.connectionError}<span>{sharedCount} / {ROLL_LOG_LIMIT}</span>{/if}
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
            {@const label = formatRollLabel(roll)}
            <li
              class="rolls-log-item"
              class:is-labelled={label}
              class:is-last={roll === rolls[0]}
              class:is-hidden={roll.hidden}
              class:is-waiting={roll.waiting}
              data-profile-id={roll.profile_id}
              data-roll-id={roll.id}
              data-hidden={roll.hidden}
              data-waiting={roll.waiting}
            >
              <div class="rolls-log-row">
                <span class="rolls-log-time">
                  {formatClock(roll.created_at)}
                  {#if roll.hidden}<Icon name="eye-off" /><span class="visually-hidden">скрытый</span>{/if}
                </span>
                <span class="rolls-log-entry">
                  <b class:is-master={roll.profile_id === 'master'} class:is-self={roll.profile_id === profileId}>
                    {profiles.nameOf(roll.profile_id)}
                  </b>
                  {#if !label}{@render rollValue(roll)}{/if}
                </span>
              </div>
              {#if label}
                <div class="rolls-log-row">
                  <span class="rolls-log-label" title={label} data-testid="roll-log-label">{label}</span>
                  <span class="rolls-log-entry is-value">{@render rollValue(roll)}</span>
                </div>
              {/if}
              {#if roll.waiting}
                <div class="rolls-log-row">
                  <span class="rolls-log-label" title="Бросок уйдёт в общий журнал, когда вернётся связь">
                    Ждёт отправки
                  </span>
                </div>
              {/if}
              {#if roll.hidden}
                <div class="rolls-log-row">
                  <span class="rolls-log-label">Скрыт</span>
                  <ConfirmButton
                    tone="default"
                    label={gameTable.activeScene?.scene.player_ids ? 'Открыть участникам' : 'Открыть всем'}
                    question="Точно?"
                    disabled={auth.connectionError !== null}
                    data-testid="roll-reveal"
                    onconfirm={() => void gameTable.revealRoll(roll.id)}
                  />
                </div>
              {/if}
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  </div>
</div>

<style>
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
    flex: none;
    padding: 0 8px;
    border-radius: var(--radius-xs);
    font: 400 13px/1 var(--font-mono);
    white-space: nowrap;
  }

  /* time, name, label and value of one roll read as one block */
  .rolls-log-item.is-labelled {
    padding-block: 4px;

    .rolls-log-row {
      min-height: 20px;
    }

    .rolls-log-entry,
    .rolls-log-label {
      padding: 2px 0;
    }
  }

  .rolls-log-item.is-waiting {
    opacity: 0.75;
  }

  .rolls-log-item.is-hidden {
    padding-bottom: 6px;
    background: color-mix(in srgb, var(--bg) 60%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .rolls-log-row {
    min-height: 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .rolls-log-label {
    min-width: 0;
    overflow: hidden;
    padding: 4px 0;
    color: var(--text-2);
    font: 400 13px/1.2 var(--font-text);
    text-overflow: ellipsis;
  }

  .rolls-log-item.is-last {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red-mid);

    .rolls-log-time {
      color: var(--text);
    }
  }

  .rolls-log-time {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text-muted);

    :global(.icon) {
      width: 14px;
      height: 14px;
    }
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

  .rolls-log-entry.is-value {
    flex: none;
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

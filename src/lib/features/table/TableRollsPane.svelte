<script lang="ts">
  // Right pane: the d20 button, the latest result and the shared roll log
  import { NAMES, type ProfileId } from '../../auth/profiles.ts'
  import { ROLL_LOG_LIMIT } from '../../repositories/game-table.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import { formatClock } from './format.ts'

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
</script>

<aside class="table-pane rolls-pane" aria-label="Броски" data-testid="rolls-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <PrimaryButton disabled={busy} onclick={onroll} data-testid="roll-button">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9z"></path>
      <path d="M12 2.5L7 10h10z M7 10l-3.5 6.5M17 10l3.5 6.5M7 10l5 11.5 5-11.5"></path>
    </svg>
    <span>{busy ? 'Бросок…' : 'Бросить d20'}</span>
  </PrimaryButton>

  <h2 class="table-block-title">Результат броска</h2>
  <div class="rolls-result" class:is-waiting={rolling || !last} aria-live="polite" data-testid="roll-result">
    <i class="rolls-corner is-top-left" aria-hidden="true"></i>
    <i class="rolls-corner is-top-right" aria-hidden="true"></i>
    <i class="rolls-corner is-bottom-left" aria-hidden="true"></i>
    <i class="rolls-corner is-bottom-right" aria-hidden="true"></i>
    {#if rolling}
      <p class="rolls-result-value">—</p>
      <p class="rolls-result-caption">d20 · ожидание броска</p>
    {:else if last}
      <p class="rolls-result-value" data-testid="roll-result-value">{last.value}</p>
      <p class="rolls-result-caption">
        d20 · <b class:is-self={last.profile_id === profileId}>{NAMES[last.profile_id]}</b> · {formatClock(
          last.created_at,
        )}
      </p>
    {:else}
      <p class="rolls-result-value">—</p>
      <p class="rolls-result-caption">d20 · бросков пока нет</p>
    {/if}
  </div>

  <div class="rolls-log">
    <h3 class="rolls-log-title">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="2"></rect><path d="M8 9h8M8 12.5h8M8 16h5"></path>
      </svg>
      Журнал бросков<span>{gameTable.rolls.length} / {ROLL_LOG_LIMIT}</span>
    </h3>
    <ol
      class="rolls-log-list table-scroll"
      aria-label="Журнал бросков, новые сверху"
      data-testid="roll-log"
      data-loaded={gameTable.rollsLoaded}
    >
      {#each gameTable.rolls as roll, index (roll.id)}
        <li class="rolls-log-item" class:is-last={index === 0} data-profile-id={roll.profile_id} data-roll-id={roll.id}>
          <span class="rolls-log-time">{formatClock(roll.created_at)}</span>
          <span class="rolls-log-entry">
            <b class:is-master={roll.profile_id === 'master'} class:is-self={roll.profile_id === profileId}>
              {NAMES[roll.profile_id]}
            </b>
            <i>→</i>
            {roll.value}
          </span>
        </li>
      {/each}
    </ol>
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
    min-height: 148px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }

  .rolls-corner {
    position: absolute;
    width: 16px;
    height: 16px;
    border: 0 solid var(--red-mid);
    filter: drop-shadow(0 0 6px color-mix(in srgb, var(--red-glow) 65%, transparent));
  }

  .rolls-corner.is-top-left {
    top: 0;
    left: 0;
    border-width: 3px 0 0 3px;
  }

  .rolls-corner.is-top-right {
    top: 0;
    right: 0;
    border-width: 3px 3px 0 0;
  }

  .rolls-corner.is-bottom-left {
    bottom: 0;
    left: 0;
    border-width: 0 0 3px 3px;
  }

  .rolls-corner.is-bottom-right {
    right: 0;
    bottom: 0;
    border-width: 0 3px 3px 0;
  }

  .rolls-result-value {
    margin: 0;
    color: var(--red-mid);
    font: 600 72px/1 var(--font-display);
    text-shadow: 0 0 18px color-mix(in srgb, var(--red-glow) 40%, transparent);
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

    svg {
      width: 14px;
      height: 14px;
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 1.8;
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
</style>

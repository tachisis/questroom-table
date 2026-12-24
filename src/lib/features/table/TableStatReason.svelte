<script lang="ts">
  // The master's words about a change of a stat: a tooltip above the difference at the right end of its row, stays until the player closes it.
  // The parent is the row's positioned box.
  import { GAME } from '../../../game/game.ts'
  import type { StatKey } from '../../repositories/game-table.ts'
  import IconButton from '../../ui/IconButton.svelte'

  let { stat, text, onclose }: { stat: StatKey; text: string; onclose: () => void } = $props()
</script>

<div class="stat-reason" data-testid="stat-reason" data-stat={stat}>
  <p>{text}</p>
  <IconButton
    icon="close"
    tone="plain"
    label="Закрыть причину: {GAME.statLabels[stat]}"
    data-testid="stat-reason-close"
    onclick={onclose}
  />
</div>

<style>
  .stat-reason {
    position: absolute;
    z-index: 2;
    right: 0;
    bottom: calc(100% + 2px);
    width: max-content;
    max-width: 120px;
    padding: 0 4px 0 8px;
    border: 1px solid var(--cyan);
    border-radius: var(--radius-s);
    background: var(--surface-disabled);
    box-shadow: 0 0 12px var(--shadow-depth);

    p {
      min-height: 32px;
      max-height: 96px;
      overflow-y: auto;
      margin: 0;
      padding: 7px 0;
      scrollbar-width: thin;
      color: var(--text);
      font: 400 13px/1.3 var(--font-text);
      overflow-wrap: anywhere;
    }

    /* the text goes around the cross */
    p::before {
      width: 24px;
      height: 20px;
      float: right;
      content: '';
    }

    > :global(.icon-button) {
      position: absolute;
      top: 0;
      right: 0;
    }
  }

  /* points at the difference */
  .stat-reason::after {
    position: absolute;
    bottom: -6px;
    right: 7px;
    width: 10px;
    height: 10px;
    border: solid var(--cyan);
    border-width: 0 1px 1px 0;
    background: var(--surface-disabled);
    content: '';
    transform: rotate(45deg);
  }
</style>

<script lang="ts">
  // «Мастер просит бросок» for a player: a card over the scene with its own button, or a block of the rolls pane
  // in the smartphone view, where the button of the pane is right under it
  import type { RollRequest } from '../../repositories/game-table.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import { isViewingAsPlayer } from '../../view-as/view-as.ts'

  interface Props {
    request: RollRequest
    onroll?: () => void
    // One row at the top: somebody else's die is falling under the card
    folded?: boolean
  }

  let { request, onroll, folded = false }: Props = $props()
</script>

<div
  class="roll-request"
  class:is-over-scene={onroll}
  class:is-folded={folded}
  role="status"
  data-testid="roll-request"
  data-folded={folded}
>
  <FieldLabel as="p" tone="alert"><span>Мастер просит бросок</span></FieldLabel>
  <p title={request.label}>{request.label}</p>
  {#if onroll}
    <PrimaryButton
      size={folded ? 'small' : 'medium'}
      disabled={isViewingAsPlayer}
      onclick={onroll}
      data-testid="roll-request-roll"
    >
      <Icon name="d20" />Бросить d20
    </PrimaryButton>
  {/if}
</div>

<style>
  .roll-request {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);

    > p:not(:global(.field-label)) {
      margin: 0;
      color: var(--text-strong);
      font: 500 16px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      overflow-wrap: anywhere;
    }
  }

  /* below the tag of a falling die, above the tools of the map */
  .roll-request.is-over-scene {
    position: absolute;
    z-index: 4;
    top: 56px;
    left: 50%;
    width: min(340px, calc(100% - 24px));
    align-items: center;
    gap: 12px;
    padding: 16px 20px 20px;
    border-radius: var(--radius-l);

    /* opaque: the text of the waiting screen must not show through */
    background: var(--surface-selected), var(--bg);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 28px color-mix(in srgb, var(--red-glow) 45%, transparent),
      0 30px 80px var(--shadow-depth);
    text-align: center;
    transform: translateX(-50%);

    > p:not(:global(.field-label)) {
      font-size: 22px;
    }
  }

  .roll-request.is-folded {
    top: 48px;
    flex-direction: row;
    justify-content: space-between;
    padding: 8px 8px 8px 16px;

    > :global(.field-label) {
      display: none;
    }

    > p:not(:global(.field-label)) {
      min-width: 0;
      overflow: hidden;
      font-size: 16px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    > :global(.primary-button) {
      flex: none;
    }
  }
</style>

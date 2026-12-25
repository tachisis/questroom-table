<script lang="ts">
  // The master asks for a roll: seen on every tab and section but «Бросок»
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'

  let { onopen }: { onopen: () => void } = $props()
  const request = $derived(gameTable.rollRequests[0])
</script>

{#if request}
  <div class="compact-request" role="status" data-testid="compact-roll-request">
    <div class="compact-request-text">
      <FieldLabel as="p" tone="alert"><span>Мастер просит бросок</span></FieldLabel>
      <p>{request.label}</p>
    </div>
    <SecondaryButton data-testid="compact-roll-request-open" onclick={onopen}>
      <Icon name="d20" />К броску
    </SecondaryButton>
  </div>
{/if}

<style>
  .compact-request {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px var(--red);
  }

  .compact-request-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;

    > p:last-child {
      margin: 0;
      color: var(--text-strong);
      font: 500 16px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      overflow-wrap: anywhere;
    }
  }

  /* A smartphone on its side with the keyboard up: the message field matters most */
  @container compact-view (max-height: 280px) {
    .compact-request {
      padding: 4px 14px;
    }

    .compact-request-text {
      > :global(.field-label) {
        display: none;
      }

      > p:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
  }
</style>

<!--
@component
Stands in the place of «Повторить» without a connection: the site goes on by itself when it is back.

**Use for:** instead of a retry button while there is no network.

**Not for:** loading that is in progress (CornerLoader).
-->

<script lang="ts">
  import StatusMessage from './StatusMessage.svelte'
</script>

<div class="connection-wait">
  <StatusMessage tone="info" icon="spinner" role="status" data-testid="connection-wait">
    Ждём сеть. Сайт продолжит сам.
  </StatusMessage>
</div>

<style>
  .connection-wait {
    :global(.icon) {
      width: 16px;
      height: 16px;
      flex: none;
      animation: connection-wait-spin 0.8s linear infinite;
    }
  }

  @keyframes connection-wait-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .connection-wait {
      :global(.icon) {
        animation: none;
      }
    }
  }
</style>

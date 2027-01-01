<!--
@component
«✓ Сохранено» in the corner of a field that saves itself. When to show it is decided by SavedNotice. `waiting`: the text is in the browser and goes to the server when the connection is back.

**Use for:** a single autosaved field, such as notes.

**Not for:** a form with a save button (SaveButton).
-->

<script lang="ts">
  import Icon from './Icon.svelte'

  // The element is always there, so that a screen reader announces the text when it appears

  interface Props {
    visible: boolean
    /** The text is in the browser and goes to the server when the connection is back */
    waiting?: boolean
  }

  let { visible, waiting = false }: Props = $props()
</script>

<span class="saved-mark" role="status" data-testid="saved-mark" data-visible={visible} data-waiting={waiting}>
  {#if waiting}Ждёт отправки{:else if visible}<Icon name="check" />Сохранено{/if}
</span>

<style>
  .saved-mark {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--cyan-text);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    /* the empty mark keeps the height and the baseline of the text: the title beside it does not move */
    &::before {
      margin-right: -4px;
      content: '\200b';
    }

    &[data-waiting='true'] {
      color: var(--text-muted);
    }

    :global(.icon) {
      width: 12px;
      height: 12px;
      stroke-width: 2.4;
    }
  }
</style>

<!--
@component
One line next to an action: a hint, a status or an error, optionally with an icon.

**Use for:** short feedback or an empty state under a field or a list.

**Not for:** a framed message with actions (NoticeBox); the state of a save (SaveButton, SavedMark).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    tone?: 'hint' | 'info' | 'error'
    icon?: IconName
    children?: Snippet
  } & Omit<HTMLAttributes<HTMLParagraphElement>, 'class'>

  let { tone = 'hint', icon, children, ...rest }: Props = $props()
</script>

<p class="status-message" data-tone={tone} {...rest}>
  {#if icon}<Icon name={icon} />{/if}
  {#if children}<span>{@render children()}</span>{/if}
</p>

<style>
  .status-message {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
    text-wrap: pretty;

    :global(.icon) {
      margin-top: 1px;
    }
  }

  .status-message[data-tone='info'] {
    color: var(--cyan-text);
  }

  .status-message[data-tone='error'] {
    color: var(--red-text);
  }
</style>

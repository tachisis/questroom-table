<!--
@component
Framed message across a pane: an error (red) or information (cyan), with an icon and optional actions on the right, such as «Обновить».

**Use for:** why something is unavailable, or a load error with a button.

**Not for:** one line next to an action (StatusMessage); a lost connection over an open section (ConnectionStrip).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    tone?: 'error' | 'info'
    /** by default an exclamation mark for errors and «i» for information */
    icon?: IconName
    actions?: Snippet
    children?: Snippet
  } & Omit<HTMLAttributes<HTMLDivElement>, 'class'>

  let { tone = 'error', icon, actions, children, ...rest }: Props = $props()
</script>

<div class="notice-box" class:has-actions={!!actions} data-tone={tone} {...rest}>
  <Icon name={icon ?? (tone === 'error' ? 'alert' : 'info')} />
  <p class="notice-box-text">{@render children?.()}</p>
  {#if actions}<div class="notice-box-actions">{@render actions()}</div>{/if}
</div>

<style>
  .notice-box {
    flex: none;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 40%, transparent);
    color: var(--text-master);
    font: 400 13px/1.45 var(--font-text);

    > :global(.icon) {
      margin-top: 2px;
      color: var(--red-text);
    }
  }

  .notice-box-text {
    min-width: 0;
    flex: 1;
    margin: 0;
  }

  .notice-box-actions {
    flex: none;
    display: flex;
    gap: 8px;
  }

  /* With a button the row is taller than one line of text, so the icon and text centre on it */
  .notice-box.has-actions {
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 12px;

    > :global(.icon) {
      margin-top: 0;
    }
  }

  .notice-box[data-tone='info'] {
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);

    > :global(.icon) {
      color: var(--cyan-text);
    }
  }
</style>

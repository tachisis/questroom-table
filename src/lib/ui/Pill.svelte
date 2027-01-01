<!--
@component
Round tag for a person: NPC on the table (red, selected) or a linked character (cyan). `avatar` adds a 24 px circle with the portrait or a letter, `remove` a × button, `toggle` an icon button for a state of the person, e.g. an NPC in ambush. The root is `<li>`: put it inside PillList.

**Use for:** a short list of people that can be removed or switched.

**Not for:** choosing players (PlayerPicker); switching views (TabButton).
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLLiAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  type Props = {
    tone?: 'default' | 'selected'
    avatar?: { url?: string | null; letter?: string }
    toggle?: {
      icon: IconName
      label: string
      pressed: boolean
      onclick: () => void
      disabled?: boolean
      testId?: string
    }
    remove?: { label: string; onclick: () => void; disabled?: boolean; testId?: string }
    children?: Snippet
  } & Omit<HTMLLiAttributes, 'class'>

  let { tone = 'default', avatar, toggle, remove, children, ...rest }: Props = $props()
</script>

<li class="pill" data-tone={tone} class:has-avatar={!!avatar} class:has-remove={!!remove || !!toggle} {...rest}>
  {#if avatar}
    <span class="pill-avatar" aria-hidden="true">
      {#if avatar.url}<img src={avatar.url} alt="" />{:else}{avatar.letter ?? ''}{/if}
    </span>
  {/if}
  <span class="pill-name">{@render children?.()}</span>
  {#if toggle}
    <button
      class="pill-remove pill-toggle"
      type="button"
      aria-label={toggle.label}
      aria-pressed={toggle.pressed}
      title={toggle.label}
      data-testid={toggle.testId}
      disabled={toggle.disabled}
      onclick={toggle.onclick}
    >
      <Icon name={toggle.icon} />
    </button>
  {/if}
  {#if remove}
    <button
      class="pill-remove"
      type="button"
      aria-label={remove.label}
      title={remove.label}
      data-testid={remove.testId}
      disabled={remove.disabled}
      onclick={remove.onclick}
    >
      <Icon name="close-small" />
    </button>
  {/if}
</li>

<style>
  .pill {
    min-width: 0;
    height: 32px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    font: 400 13px/1 var(--font-text);
  }

  .pill[data-tone='selected'] {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 70%, transparent);
    color: var(--text-strong);
  }

  .pill.has-avatar {
    padding-left: 4px;
  }

  .pill.has-remove {
    padding-right: 4px;
  }

  .pill-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pill-avatar {
    flex: none;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 50%;
    background: var(--surface-tile);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-muted);
    font: 500 11px/1 var(--font-mono);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 20%;
    }
  }

  .pill-remove {
    position: relative;
    width: 24px;
    height: 24px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--red-text);
    cursor: pointer;

    :global(.icon) {
      width: 14px;
      height: 14px;
      stroke-width: 2;
    }
  }

  .pill-remove::after {
    position: absolute;
    inset: -4px;
    content: '';
  }

  .pill-toggle {
    color: var(--text-muted);

    :global(.icon) {
      width: 16px;
      height: 16px;
    }
  }

  .pill-toggle[aria-pressed='true'] {
    background: var(--red-deep);
    color: var(--text-strong);
  }

  .pill-remove:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 1px;
  }

  .pill-remove:disabled {
    opacity: 0.4;
    cursor: default;
  }

  @media (hover: hover) {
    .pill-remove:hover:not(:disabled) {
      background: color-mix(in srgb, var(--red) 20%, transparent);
      color: var(--text-strong);
    }
  }
</style>

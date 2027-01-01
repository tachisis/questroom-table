<!--
@component
«Сохранить» of a form that saves itself; the button also shows the state of the save. Pressable only while there is something to save. `primary`: the first save, the one that makes a new record.

**Use for:** every form with autosave (`SaveState`).

**Not for:** a field that saves itself without a button (SavedMark); other actions (PrimaryButton, SecondaryButton).
-->

<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'
  import PrimaryButton from './PrimaryButton.svelte'
  import SecondaryButton from './SecondaryButton.svelte'
  import type { SaveState } from './save-state.ts'

  type Props = {
    /** idle: a new form with nothing typed yet */
    state: SaveState
    onsave: () => void
    wide?: boolean
    primary?: boolean
  } & Omit<HTMLButtonAttributes, 'class' | 'onclick' | 'children'>

  let { state, onsave, disabled = false, wide = false, primary = false, ...rest }: Props = $props()

  const VIEWS: Record<SaveState, { label: string; icon?: IconName }> = {
    idle: { label: 'Сохранить' },
    dirty: { label: 'Сохранить' },
    saving: { label: 'Сохранение', icon: 'spinner' },
    saved: { label: 'Сохранено', icon: 'check' },
    error: { label: 'Не сохранено', icon: 'alert' },
  }
  const view = $derived(VIEWS[state])
  const isPressable = $derived(state === 'dirty' || state === 'error')
</script>

{#snippet content()}
  <span class="save-button-content" data-state={state}>
    {#if view.icon}<Icon name={view.icon} />{/if}{view.label}
  </span>
{/snippet}

{#if primary}
  <PrimaryButton
    size="small"
    {wide}
    data-save-state={state}
    title={state === 'error' ? 'Нажми, чтобы сохранить ещё раз' : undefined}
    {...rest}
    disabled={disabled || !isPressable}
    onclick={onsave}
  >
    {@render content()}
  </PrimaryButton>
{:else}
  <SecondaryButton
    {wide}
    data-save-state={state}
    tone={state === 'error' ? 'danger' : 'default'}
    title={state === 'error' ? 'Нажми, чтобы сохранить ещё раз' : undefined}
    {...rest}
    disabled={disabled || !isPressable}
    onclick={onsave}
  >
    {@render content()}
  </SecondaryButton>
{/if}
<span class="save-button-status" role="status">{view.icon ? view.label : ''}</span>

<style>
  /* One width for every state, so that the buttons next to it stay in place */
  .save-button-content {
    min-width: 104px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .save-button-content[data-state='saved'] {
    color: var(--cyan-text);
  }

  .save-button-content[data-state='saving'] {
    color: var(--text-2);

    :global(.icon) {
      animation: save-button-spin 0.8s linear infinite;
    }
  }

  .save-button-status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @keyframes save-button-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .save-button-content[data-state='saving'] {
      :global(.icon) {
        animation: none;
      }
    }
  }
</style>

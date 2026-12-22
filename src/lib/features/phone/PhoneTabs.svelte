<script lang="ts">
  // Bottom bar of the phone. In the master's phone «Новое сообщение» stands between the two sections.
  import CountBadge from '../../ui/CountBadge.svelte'
  import Icon, { type IconName } from '../../ui/Icon.svelte'

  type Target = 'messages' | 'compose' | 'contacts'

  interface Props {
    current: string
    unread?: number
    canCompose?: boolean
    onselect: (target: Target) => void
  }

  let { current, unread = 0, canCompose = false, onselect }: Props = $props()
</script>

{#snippet tab(target: Target, icon: IconName, label: string, count = 0)}
  <button
    type="button"
    class="phone-tab"
    aria-current={current === target ? 'page' : undefined}
    data-testid="phone-tab-{target}"
    onclick={() => onselect(target)}
  >
    <Icon name={icon} />{label}
    <CountBadge {count} />
  </button>
{/snippet}

<nav class="phone-tabs" aria-label="Разделы телефона">
  {@render tab('messages', 'message', 'Переписки', unread)}
  {#if canCompose}{@render tab('compose', 'plus', 'Новое сообщение')}{/if}
  {@render tab('contacts', 'person', 'Контакты')}
</nav>

<style>
  .phone-tabs {
    flex: none;
    display: grid;
    grid-auto-columns: minmax(max-content, 1fr);
    grid-auto-flow: column;
    padding: 0 14px 12px;
    border-top: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .phone-tab {
    position: relative;
    height: 56px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    font: 500 12px/1 var(--font-text);

    :global(.icon) {
      width: 20px;
      height: 20px;
    }

    :global(.count-badge) {
      position: absolute;
      top: 5px;
      left: calc(50% + 10px);
    }
  }

  .phone-tab[aria-current='page'] {
    color: var(--text-title);
  }

  .phone-tab[aria-current='page']::before {
    position: absolute;
    top: -1px;
    right: 24%;
    left: 24%;
    height: 2px;
    background: var(--red);
    content: '';
  }

  @media (hover: hover) {
    .phone-tab:hover {
      color: var(--text-title);
    }
  }
</style>

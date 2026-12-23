<script lang="ts" module>
  import type { IconName } from './Icon.svelte'

  export interface BottomTab<Id extends string = string> {
    id: Id
    icon: IconName
    label: string
    count?: number
  }
</script>

<script lang="ts" generics="Id extends string">
  // Bottom bar with an icon, a label and a counter on each tab: the character phone and the compact view
  import CountBadge from './CountBadge.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    tabs: BottomTab<Id>[]
    current: string
    // Name of the bar for screen readers
    label: string
    // data-testid of a tab is this and its id: phone-tab-messages
    testIdPrefix: string
    onselect: (id: Id) => void
  }

  let { tabs, current, label, testIdPrefix, onselect }: Props = $props()
</script>

<nav class="bottom-tabs" aria-label={label}>
  {#each tabs as tab (tab.id)}
    <button
      type="button"
      class="bottom-tab"
      aria-current={current === tab.id ? 'page' : undefined}
      data-testid="{testIdPrefix}-{tab.id}"
      onclick={() => onselect(tab.id)}
    >
      <Icon name={tab.icon} />{tab.label}
      <CountBadge count={tab.count ?? 0} data-testid="{testIdPrefix}-{tab.id}-count" />
    </button>
  {/each}
</nav>

<style>
  .bottom-tabs {
    flex: none;
    display: grid;
    grid-auto-columns: minmax(max-content, 1fr);
    grid-auto-flow: column;
    padding: 0 14px 12px;
    border-top: 1px solid var(--phone-line);
    background: var(--phone-chrome);
  }

  .bottom-tab {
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

  .bottom-tab[aria-current='page'] {
    color: var(--text-title);
  }

  .bottom-tab[aria-current='page']::before {
    position: absolute;
    top: -1px;
    right: 24%;
    left: 24%;
    height: 2px;
    background: var(--red);
    content: '';
  }

  @media (hover: hover) {
    .bottom-tab:hover {
      color: var(--text-title);
    }
  }
</style>

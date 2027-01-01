<!--
@component
Bottom bar of sections with an icon, a label and a counter.

**Use for:** switching the sections of a small screen: the phone of a character and the smartphone view.

**Not for:** tabs inside a pane of the full-size site (TabButton).
-->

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
    /** Name of the bar for screen readers */
    label: string
    /** data-testid of a tab is this and its id: phone-tab-messages */
    testIdPrefix: string
    onselect: (id: Id) => void
  }

  let { tabs, current, label, testIdPrefix, onselect }: Props = $props()
</script>

<nav class="bottom-tabs" class:is-crowded={tabs.length > 4} aria-label={label}>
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

  /* Five labels must fit 320 px: columns by the width of the label leave even gaps between them */
  .bottom-tabs.is-crowded {
    grid-auto-columns: auto;
    padding-inline: 6px;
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

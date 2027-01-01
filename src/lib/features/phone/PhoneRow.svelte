<!--
@component
A line of a phone list: avatar, name and a note, on the right the time and the counter or an action (children). With `onclick` the whole line is a button.

**Use for:** conversations and contacts of the phone.

**Not for:** lists outside the phone.
-->

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import type { PhoneParty } from '../../repositories/phone.ts'
  import CountBadge from '../../ui/CountBadge.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'

  type Props = {
    party: PhoneParty
    assets: Pick<TableAssetUrls, 'url'>
    name: string
    /** Two people in the name: it may take two lines */
    pair?: boolean
    note: string
    time?: string
    count?: number
    onclick?: () => void
    children?: Snippet
  } & Omit<HTMLAttributes<HTMLElement>, 'class' | 'onclick'>

  let { party, assets, name, pair = false, note, time, count = 0, onclick, children, ...rest }: Props = $props()
</script>

<svelte:element
  this={onclick ? 'button' : 'div'}
  type={onclick ? 'button' : undefined}
  role={onclick ? 'button' : undefined}
  class="phone-row"
  class:is-unread={count > 0}
  {onclick}
  {...rest}
>
  <PhoneAvatar {party} {assets} />
  <span class="phone-row-text">
    <span class="phone-row-line">
      <span class="phone-name" class:is-pair={pair} data-testid="phone-row-name">{name}</span>
      {#if time}<span class="phone-time">{time}</span>{/if}
    </span>
    <span class="phone-row-line">
      <span class="phone-note">{note}</span>
      <CountBadge {count} data-testid="phone-row-count" />
    </span>
  </span>
  {@render children?.()}
</svelte:element>

<style>
  .phone-row {
    width: 100%;
    min-height: 64px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border: 0;
    border-bottom: 1px solid var(--phone-line);
    background: none;
    color: var(--text);
    text-align: left;
  }

  button.phone-row {
    cursor: pointer;
  }

  button.phone-row:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -3px;
  }

  .phone-row-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .phone-row-line {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  .phone-row.is-unread {
    .phone-note {
      color: var(--text);
    }

    .phone-time {
      color: var(--red-text);
    }
  }

  @media (hover: hover) {
    button.phone-row:hover {
      background: var(--phone-chrome);
    }
  }
</style>

<script lang="ts">
  // The phone and its notification over every inner section; App mounts it next to InnerLayout
  import './phone.css'
  import { onDestroy, type Snippet } from 'svelte'
  import { phone } from '../../stores/phone.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneDialog from './PhoneDialog.svelte'
  import PhoneNotification from './PhoneNotification.svelte'
  import { initPhoneSound, playPhoneSound } from './phone-sound.ts'

  // available: false on the small-window stub and under «Нет связи с сервером»
  // children: notifications of other sections, they stand above the phone's
  let { available, children }: { available: boolean; children?: Snippet } = $props()

  const assets = new TableAssetUrls()
  let playedCount = phone.incomingCount

  $effect(() => initPhoneSound())

  $effect(() => {
    if (phone.incomingCount === playedCount) return
    playedCount = phone.incomingCount
    playPhoneSound()
  })

  onDestroy(() => assets.dispose())
</script>

{#if available}
  <div class="notification-corner">
    {@render children?.()}
    <PhoneNotification {assets} />
  </div>
  {#if phone.isOpen}<PhoneDialog {assets} />{/if}
{/if}

<style>
  /* 16 px above the 52 px bottom bar of every inner section */
  .notification-corner {
    position: fixed;
    z-index: 10;
    right: 16px;
    bottom: 68px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 12px;
    pointer-events: none;

    > :global(.corner-notification) {
      pointer-events: auto;
    }
  }
</style>

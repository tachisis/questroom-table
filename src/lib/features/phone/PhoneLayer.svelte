<script lang="ts">
  // The phone and its notification over every inner section; App mounts it next to InnerLayout
  import './phone.css'
  import { onDestroy } from 'svelte'
  import { phone } from '../../stores/phone.svelte.ts'
  import { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneDialog from './PhoneDialog.svelte'
  import PhoneNotification from './PhoneNotification.svelte'
  import { initPhoneSound, playPhoneSound } from './phone-sound.ts'

  // available: false on the small-window stub and under «Нет связи с сервером»
  let { available }: { available: boolean } = $props()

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
  {#if phone.isOpen}
    <PhoneDialog {assets} />
  {:else if phone.notificationVisible}
    <PhoneNotification {assets} />
  {/if}
{/if}

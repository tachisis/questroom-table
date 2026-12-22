<script lang="ts">
  // Portrait of a side of the conversation, or its letter: «А» for the anonym, «?» for an unknown sender
  import type { PhoneParty } from '../../repositories/phone.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { partyLetter } from './phone-format.ts'

  let { party, assets }: { party: PhoneParty; assets: TableAssetUrls } = $props()

  const url = $derived(assets.url('portraits', party.portrait_path))
</script>

<span class="phone-avatar" aria-hidden="true">
  {#if url}<img src={url} alt="" />{:else}{partyLetter(party)}{/if}
</span>

<style>
  .phone-avatar {
    width: 40px;
    height: 40px;
    flex: none;
    display: grid;
    overflow: hidden;
    place-items: center;
    border-radius: 50%;
    background: var(--phone-avatar);
    color: var(--red-text);
    font: 500 17px/1 var(--font-display);

    img {
      width: 100%;
      height: 100%;
      display: block;
      filter: saturate(0.8);
      object-fit: cover;
      object-position: 50% 15%;
    }
  }
</style>

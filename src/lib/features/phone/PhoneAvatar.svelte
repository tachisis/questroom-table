<!--
@component
Portrait of a side of a conversation, or its letter: «А» for the anonym, «?» for an unknown sender. `size`: 40 px in the phone, 44 px in the notification.

**Use for:** the phone and its notification.

**Not for:** portraits of dossiers (CharacterPortrait).
-->

<script lang="ts">
  import type { PhoneParty } from '../../repositories/phone.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { partyLetter } from './phone-names.ts'

  interface Props {
    party: PhoneParty
    assets: Pick<TableAssetUrls, 'url'>
    /** 40 px in the phone, 44 px in the notification */
    size?: 'medium' | 'large'
  }

  let { party, assets, size = 'medium' }: Props = $props()

  const url = $derived(assets.url('portraits', party.portrait_path))
</script>

<span class="phone-avatar" data-size={size} aria-hidden="true">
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

  .phone-avatar[data-size='large'] {
    width: 44px;
    height: 44px;
  }
</style>

<script lang="ts">
  // «Контакты»: the phone book. In a player's phone the master edits it: adds NPCs and removes them.
  // Numbers the player saved are the player's own: they are renamed and removed in the conversation.
  import type { Snippet } from 'svelte'
  import type { PhoneParty } from '../../repositories/phone.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneRow from './PhoneRow.svelte'
  import { partyName, playerNick } from './phone-format.ts'

  let { assets }: { assets: TableAssetUrls } = $props()

  const players = $derived((phone.contacts ?? []).filter((party) => party.kind === 'player'))
  const others = $derived((phone.contacts ?? []).filter((party) => party.kind !== 'player'))

  function note(party: PhoneParty) {
    if (party.kind === 'player') return `Игрок · ${playerNick(party.key)}`
    if (party.kind === 'anon') return 'номер скрыт'
    return party.kind === 'unknown' ? `номер …${party.number}` : party.occupation
  }

  function removeFromBook(party: PhoneParty) {
    void phone.setContact(phone.owner!.replace('player:', ''), party.key.replace('npc:', ''), false)
  }
</script>

{#snippet row(party: PhoneParty, onclick?: () => void, action?: Snippet)}
  <PhoneRow
    {party}
    {assets}
    name={partyName(party)}
    pair={!!party.real_name}
    note={note(party)}
    data-testid="phone-contact"
    data-contact={party.key}
    {onclick}
    children={action}
  />
{/snippet}

<div class="phone-list" data-testid="phone-contacts" data-loaded={phone.contacts !== null}>
  {#if phone.contacts}
    <div class="phone-contacts-section"><FieldLabel as="p"><span>Игроки</span></FieldLabel></div>
    {#each players as party (party.key)}
      {@render row(party, () => phone.openChat(party))}
    {/each}
    {#if others.length}
      <div class="phone-contacts-section"><FieldLabel as="p"><span>Остальные</span></FieldLabel></div>
      {#each others as party (party.key)}
        {#if phone.isViewing && party.kind === 'npc'}
          {#snippet remove()}
            <ConfirmButton
              tone="default"
              label="Убрать"
              question="Точно убрать?"
              about="из книжки: {partyName(party)}"
              data-testid="phone-contact-remove"
              onconfirm={() => removeFromBook(party)}
            />
          {/snippet}
          {@render row(party, undefined, remove)}
        {:else}
          {@render row(party, () => phone.openChat(party))}
        {/if}
      {/each}
    {/if}
    {#if phone.isViewing}
      <div class="phone-contacts-add">
        <SecondaryButton wide onclick={() => phone.showScreen('add')} data-testid="phone-contact-add">
          <Icon name="plus" />Добавить NPC
        </SecondaryButton>
      </div>
    {/if}
  {/if}
</div>

<style>
  .phone-contacts-section {
    padding: 16px 14px 8px;
    border-bottom: 1px solid var(--phone-line);
  }

  .phone-contacts-add {
    padding: 14px;
  }
</style>

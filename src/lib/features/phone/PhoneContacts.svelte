<script lang="ts">
  // «Контакты»: the phone book. In a player's phone the master edits it: adds NPCs and removes them.
  // Numbers the player saved are the player's own: they are renamed and removed in the conversation.
  import { onDestroy } from 'svelte'
  import type { PhoneParty } from '../../repositories/phone.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { partyName, playerNick } from './phone-format.ts'

  const CONFIRM_MS = 4000

  let { assets }: { assets: TableAssetUrls } = $props()

  let confirmingKey = $state('')
  let confirmTimer: ReturnType<typeof setTimeout> | undefined

  const players = $derived((phone.contacts ?? []).filter((party) => party.kind === 'player'))
  const others = $derived((phone.contacts ?? []).filter((party) => party.kind !== 'player'))

  onDestroy(() => clearTimeout(confirmTimer))

  function note(party: PhoneParty) {
    if (party.kind === 'player') return `Игрок · ${playerNick(party.key)}`
    if (party.kind === 'anon') return 'номер скрыт'
    return party.kind === 'unknown' ? `номер …${party.number}` : party.occupation
  }

  function pressRemove(party: PhoneParty) {
    clearTimeout(confirmTimer)
    if (confirmingKey === party.key) {
      confirmingKey = ''
      void phone.setContact(phone.owner!.replace('player:', ''), party.key.replace('npc:', ''), false)
      return
    }
    confirmingKey = party.key
    confirmTimer = setTimeout(() => (confirmingKey = ''), CONFIRM_MS)
  }
</script>

{#snippet contactText(party: PhoneParty)}
  <PhoneAvatar {party} {assets} />
  <span class="phone-row-text">
    <span class="phone-name" class:is-pair={!!party.real_name}>{partyName(party)}</span>
    <span class="phone-note">{note(party)}</span>
  </span>
{/snippet}

<div class="phone-list" data-testid="phone-contacts" data-loaded={phone.contacts !== null}>
  {#if phone.contacts}
    <div class="phone-contacts-section"><FieldLabel as="p"><span>Игроки</span></FieldLabel></div>
    {#each players as party (party.key)}
      <button
        type="button"
        class="phone-row"
        data-testid="phone-contact"
        data-contact={party.key}
        onclick={() => phone.openChat(party)}
      >
        {@render contactText(party)}
      </button>
    {/each}
    {#if others.length}
      <div class="phone-contacts-section"><FieldLabel as="p"><span>Остальные</span></FieldLabel></div>
      {#each others as party (party.key)}
        {#if phone.isViewing && party.kind === 'npc'}
          {@const confirming = confirmingKey === party.key}
          <div class="phone-row" data-testid="phone-contact" data-contact={party.key}>
            {@render contactText(party)}
            <SecondaryButton
              tone={confirming ? 'confirm' : 'default'}
              aria-label="{confirming ? 'Точно убрать' : 'Убрать'} из книжки: {partyName(party)}"
              data-testid="phone-contact-remove"
              data-confirm={confirming}
              onclick={() => pressRemove(party)}
            >
              {confirming ? 'Точно убрать?' : 'Убрать'}
            </SecondaryButton>
          </div>
        {:else}
          <button
            type="button"
            class="phone-row"
            data-testid="phone-contact"
            data-contact={party.key}
            onclick={() => phone.openChat(party)}
          >
            {@render contactText(party)}
          </button>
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

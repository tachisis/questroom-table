<script lang="ts">
  // The master puts an NPC into the phone book of the player whose phone is open
  import { onMount } from 'svelte'
  import type { ProfileId } from '../../auth/profiles.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import SearchField from '../../ui/SearchField.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { characterDisplayName } from '../characters/display-name.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { playerNick } from './phone-format.ts'

  let { assets }: { assets: TableAssetUrls } = $props()

  let heading = $state<HTMLElement>()
  let query = $state('')
  let adding = $state(false)

  const normalize = (value: string) => value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е')
  const playerId = $derived((phone.owner ?? '').replace('player:', '') as ProfileId)
  const loaded = $derived(phone.npcs !== null && phone.booksLoaded)
  const found = $derived(
    (loaded ? (phone.npcs ?? []) : []).filter(
      (npc) =>
        !phone.isInBook(playerId, npc.id) &&
        [npc.name, npc.alias].some((value) => normalize(value).includes(normalize(query))),
    ),
  )

  onMount(() => heading?.focus({ preventScroll: true }))

  async function addContact(npcId: string) {
    if (adding) return
    adding = true
    const added = await phone.setContact(playerId, npcId, true)
    adding = false
    if (added && phone.screen === 'add') phone.showScreen('contacts')
  }

  // Esc in a filled search clears it and leaves the phone open
  function keepOpenOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && query) event.preventDefault()
  }
</script>

<header class="phone-header has-back">
  <button
    type="button"
    class="phone-back"
    aria-label="Назад к контактам"
    data-testid="phone-back"
    onclick={() => phone.showScreen('contacts')}
  >
    <Icon name="left" />
  </button>
  <div class="phone-header-text">
    <h2 class="phone-title" tabindex="-1" bind:this={heading}>Добавить NPC</h2>
    <p class="phone-owner">Телефонная книжка · {playerNick(phone.owner ?? '')}</p>
  </div>
</header>
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="phone-search" onkeydowncapture={keepOpenOnEscape}>
  <SearchField label="Поиск NPC" placeholder="ФИО или кличка" bind:value={query} data-testid="phone-npc-search" />
</div>
<div class="phone-list" data-testid="phone-npc-list" data-loaded={loaded}>
  {#each found as npc (npc.id)}
    {@const name = characterDisplayName(npc)}
    <div class="phone-row" data-testid="phone-npc" data-npc-id={npc.id}>
      <PhoneAvatar
        party={{
          key: `npc:${npc.id}`,
          kind: 'npc',
          name,
          occupation: npc.occupation,
          portrait_path: npc.portrait_path,
        }}
        {assets}
      />
      <span class="phone-row-text">
        <span class="phone-name">{name}</span>
        <span class="phone-note">{npc.occupation}</span>
      </span>
      <SecondaryButton
        aria-label="Добавить в книжку: {name}"
        disabled={adding}
        data-testid="phone-npc-add"
        onclick={() => void addContact(npc.id)}
      >
        Добавить
      </SecondaryButton>
    </div>
  {:else}
    {#if loaded}<p class="phone-empty">Персонаж не найден</p>{/if}
  {/each}
</div>

<style>
  .phone-search {
    flex: none;
    padding: 12px 14px;
    border-bottom: 1px solid var(--phone-line);
  }
</style>

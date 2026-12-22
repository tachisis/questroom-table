<script lang="ts">
  // «Новое сообщение»: the master writes first, as the anonym or any NPC, to one player or to all of them
  import { onMount } from 'svelte'
  import { NAMES, TABLE_PLAYER_ORDER } from '../../auth/profiles.ts'
  import type { PhoneParty } from '../../repositories/phone.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import { characterDisplayName } from '../characters/display-name.ts'
  import { UNKNOWN_NAME } from './phone-format.ts'

  let heading = $state<HTMLElement>()

  const message = $derived(phone.newMessage)
  const npcs = $derived(
    (phone.npcs ?? [])
      .map((npc) => ({ id: npc.id, name: characterDisplayName(npc) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' })),
  )
  const sender = $derived.by((): PhoneParty => {
    const npc = phone.npcs?.find((item) => item.id === message.from)
    if (!npc) return { key: 'anon', kind: 'anon', name: '', occupation: '', portrait_path: null }
    const { occupation, portrait_path } = npc
    return { key: `npc:${npc.id}`, kind: 'npc', name: characterDisplayName(npc), occupation, portrait_path }
  })
  // Players whose phone book has no such NPC
  const unknownTo = $derived(
    message.from === 'anon' || !phone.booksLoaded
      ? []
      : TABLE_PLAYER_ORDER.filter(
          (id) => (message.to === 'all' || message.to === id) && !phone.isInBook(id, message.from),
        ),
  )
  const hint = $derived.by(() => {
    if (unknownTo.length) {
      // A player may have saved the number under a name of their own
      const seenAs = Map.groupBy(unknownTo, (id) => phone.savedName(id, message.from) || UNKNOWN_NAME)
      return [...seenAs]
        .map(([name, ids]) => {
          if (ids.length === TABLE_PLAYER_ORDER.length) return `Все увидят: ${name}`
          const names = ids.map((id) => NAMES[id])
          const list = [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' и ')
          return `${list} ${ids.length > 1 ? 'увидят' : 'увидит'}: ${name}`
        })
        .join('. ')
    }
    return message.to === 'all' ? 'Каждый получит личное сообщение' : ''
  })

  onMount(() => heading?.focus({ preventScroll: true }))

  function playerLabel(id: string) {
    const name = phone.contacts?.find((party) => party.key === `player:${id}`)?.name
    return name ? `${NAMES[id]} · ${name}` : NAMES[id]
  }
</script>

<header class="phone-header has-back">
  <button
    type="button"
    class="phone-back"
    aria-label="Назад к перепискам"
    data-testid="phone-back"
    onclick={() => phone.showScreen('messages')}
  >
    <Icon name="left" />
  </button>
  <div class="phone-header-text">
    <h2 class="phone-title" tabindex="-1" bind:this={heading}>Новое сообщение</h2>
    <p class="phone-owner">Телефон мастера</p>
  </div>
</header>
<form
  class="phone-compose"
  data-testid="phone-compose"
  onsubmit={(event) => {
    event.preventDefault()
    void phone.sendNewMessage(sender)
  }}
>
  <div class="phone-compose-field">
    <FieldLabel as="label" for="phone-compose-from">От кого</FieldLabel>
    <SelectField
      id="phone-compose-from"
      disabled={phone.sendingNewMessage}
      bind:value={message.from}
      data-testid="phone-compose-from"
    >
      <option value="anon">Аноним</option>
      {#each npcs as npc (npc.id)}<option value={npc.id}>{npc.name}</option>{/each}
    </SelectField>
  </div>
  <div class="phone-compose-field">
    <FieldLabel as="label" for="phone-compose-to">Кому</FieldLabel>
    <SelectField
      id="phone-compose-to"
      disabled={phone.sendingNewMessage}
      bind:value={message.to}
      data-testid="phone-compose-to"
    >
      <option value="" disabled>Выбери получателя</option>
      <option value="all">Все игроки</option>
      {#each TABLE_PLAYER_ORDER as id (id)}<option value={id}>{playerLabel(id)}</option>{/each}
    </SelectField>
  </div>
  <div class="phone-compose-field">
    <FieldLabel as="label" for="phone-compose-text">Сообщение</FieldLabel>
    <TextArea
      id="phone-compose-text"
      size="tall"
      placeholder="Например: «Не оборачивайся»"
      maxlength={1000}
      readonly={phone.sendingNewMessage}
      bind:value={message.text}
      data-testid="phone-compose-text"
    />
  </div>
  <div data-testid="phone-compose-hint" data-unknown={unknownTo.length}>
    <StatusMessage tone={unknownTo.length ? 'info' : 'hint'}>{hint}</StatusMessage>
  </div>
  <PrimaryButton
    type="submit"
    disabled={!phone.npcs || !message.to || !message.text.trim() || phone.sendingNewMessage}
    data-testid="phone-compose-send"
  >
    <Icon name="send" />
    {phone.sendingNewMessage ? 'Отправляется…' : 'Отправить'}
  </PrimaryButton>
</form>

<style>
  .phone-compose {
    min-height: 0;
    flex: 1;
    display: flex;
    overflow-y: auto;
    flex-direction: column;
    gap: 16px;
    padding: 16px 14px;
  }

  .phone-compose-field {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>

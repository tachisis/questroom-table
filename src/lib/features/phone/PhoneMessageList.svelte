<script lang="ts">
  // «Переписки»: the conversations of the open phone, newest first
  import type { PhoneThread } from '../../repositories/phone.ts'
  import { phone } from '../../stores/phone.svelte.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneRow from './PhoneRow.svelte'
  import { formatThreadTime } from './phone-format.ts'
  import { conversationTitle, partyName, playerNick } from './phone-names.ts'

  let { assets }: { assets: TableAssetUrls } = $props()

  function author(thread: PhoneThread) {
    if (thread.last.outgoing) return phone.isViewing ? `${playerNick(thread.self.key)}: ` : 'Ты: '
    // The title names both sides, so the text says which of them wrote it
    return phone.owner === 'master' ? `${playerNick(thread.peer.key)}: ` : ''
  }

  function preview(thread: PhoneThread) {
    // Several unknown senders look alike: the number tells them apart
    const number = thread.peer.kind === 'unknown' && !thread.peer.name ? `…${thread.peer.number} · ` : ''
    return number + author(thread) + thread.last.body
  }
</script>

<div class="phone-list" data-testid="phone-threads" data-loaded={phone.threads !== null}>
  {#each phone.threads ?? [] as thread (`${thread.self.key}|${thread.peer.key}`)}
    <PhoneRow
      party={thread.peer}
      {assets}
      name={phone.owner === 'master' ? conversationTitle(thread.self, thread.peer) : partyName(thread.peer)}
      pair={phone.owner === 'master' || !!thread.peer.real_name}
      note={preview(thread)}
      time={formatThreadTime(thread.last.created_at)}
      count={thread.unread}
      data-testid="phone-thread"
      data-self={thread.self.key}
      data-peer={thread.peer.key}
      data-kind={thread.peer.kind}
      onclick={() => phone.openChat(thread.peer, thread.self)}
    />
  {:else}
    {#if phone.threads}<p class="phone-empty" data-testid="phone-empty">Переписок пока нет</p>{/if}
  {/each}
</div>

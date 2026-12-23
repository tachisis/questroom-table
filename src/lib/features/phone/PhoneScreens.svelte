<script lang="ts">
  // What the open phone shows; the store decides. Used by the phone body (PhoneDialog) and, without it, by the
  // compact view, which has its own bottom bar (hideTabs).
  import { phone } from '../../stores/phone.svelte.ts'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAddContact from './PhoneAddContact.svelte'
  import PhoneChat from './PhoneChat.svelte'
  import PhoneCompose from './PhoneCompose.svelte'
  import PhoneContacts from './PhoneContacts.svelte'
  import PhoneHeader from './PhoneHeader.svelte'
  import PhoneMessageList from './PhoneMessageList.svelte'
  import PhoneTabs from './PhoneTabs.svelte'

  interface Props {
    assets: TableAssetUrls
    ownerLabel: string
    hideTabs?: boolean
  }

  let { assets, ownerLabel, hideTabs = false }: Props = $props()
</script>

{#if phone.screen === 'chat'}
  {#key `${phone.chat?.self}|${phone.chat?.peer}`}<PhoneChat {assets} />{/key}
{:else if phone.screen === 'add'}
  <PhoneAddContact {assets} />
{:else if phone.screen === 'compose'}
  <PhoneCompose />
{:else}
  {#key phone.screen}
    <PhoneHeader title={phone.screen === 'contacts' ? 'Контакты' : 'Переписки'} subtitle={ownerLabel} />
  {/key}
  {#if phone.screen === 'contacts'}<PhoneContacts {assets} />{:else}<PhoneMessageList {assets} />{/if}
{/if}
{#if phone.screen !== 'chat' && phone.notice}
  <div class="phone-notice">
    <StatusMessage tone="error" role="alert" data-testid="phone-notice">{phone.notice}</StatusMessage>
  </div>
{/if}
{#if phone.connectionLost}
  <div class="phone-notice">
    <StatusMessage tone="error" role="status" data-testid="phone-connection">
      Нет связи с сервером. Пробую ещё раз…
    </StatusMessage>
  </div>
{/if}
{#if !hideTabs && (phone.screen === 'messages' || phone.screen === 'contacts')}
  <PhoneTabs
    current={phone.screen}
    unread={phone.otherUnreadCount}
    canCompose={phone.owner === 'master'}
    onselect={(target) => phone.showScreen(target)}
  />
{/if}

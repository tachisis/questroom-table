<script lang="ts">
  // The phone on a smartphone screen: a switch of its lists above, the screens of the phone under it
  import { phone } from '../../stores/phone.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import PhoneScreens from '../phone/PhoneScreens.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'

  interface Props {
    assets: TableAssetUrls
    label: string
    ownerLabel: string
    unread: number
    // The master writes first
    canCompose?: boolean
  }

  let { assets, label, ownerLabel, unread, canCompose = false }: Props = $props()

  const isList = $derived(phone.screen === 'messages' || phone.screen === 'contacts')
</script>

<section class="compact-section compact-phone" aria-label={label}>
  {#if isList}
    <div class="compact-phone-lists" class:is-composing={canCompose}>
      <TabButton
        selected={phone.screen === 'messages'}
        aria-pressed={phone.screen === 'messages'}
        count={unread || undefined}
        data-testid="compact-phone-messages"
        onclick={() => phone.showScreen('messages')}
      >
        Переписки
      </TabButton>
      <TabButton
        selected={phone.screen === 'contacts'}
        aria-pressed={phone.screen === 'contacts'}
        data-testid="compact-phone-contacts"
        onclick={() => phone.showScreen('contacts')}
      >
        Контакты
      </TabButton>
      {#if canCompose}
        <TabButton
          selected={false}
          aria-label="Новое сообщение"
          data-testid="compact-phone-compose"
          onclick={() => phone.showScreen('compose')}
        >
          <Icon name="plus" />
        </TabButton>
      {/if}
    </div>
  {/if}
  {#if phone.isOpen}<PhoneScreens {assets} {ownerLabel} hideTabs />{/if}
</section>

<style>
  .compact-phone-lists {
    flex: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 10px 14px;
    background: var(--phone-chrome);
  }

  .compact-phone-lists.is-composing {
    grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
  }

  /* The switch above already names the list */
  .compact-phone-lists ~ :global(.phone-header) {
    display: none;
  }

  /* A smartphone on its side with the keyboard up: the message field matters most */
  @container compact-view (max-height: 280px) {
    .compact-phone-lists {
      display: none;
    }

    .compact-phone {
      :global(.phone-contact-offer) {
        display: none;
      }
    }
  }
</style>

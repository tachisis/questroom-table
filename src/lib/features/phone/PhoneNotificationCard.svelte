<!--
@component
The card in the corner of the page: who wrote and how many messages wait. PhoneNotification decides when to show it.

**Use for:** new messages of the phone.

**Not for:** other notifications (CornerNotification).
-->

<script lang="ts">
  import type { PhoneParty } from '../../repositories/phone.ts'
  import CornerNotification from '../../ui/CornerNotification.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import PhoneAvatar from './PhoneAvatar.svelte'
  import { formatNewMessages } from './phone-format.ts'

  interface Props {
    party: PhoneParty
    assets: Pick<TableAssetUrls, 'url'>
    sender: string
    count: number
    time: string
    onopen: () => void
    onhide: () => void
    /** Folded: only the phone icon with the counter */
    collapsed?: boolean
    /** The pointer or the focus is on the card: it must not fold under the hand */
    onhold?: (held: boolean) => void
  }

  let { party, assets, sender, count, time, onopen, onhide, collapsed = false, onhold }: Props = $props()
</script>

<CornerNotification
  label="Уведомление телефона"
  icon="phone"
  foldedLabel="{formatNewMessages(count)}. {sender}"
  title={formatNewMessages(count)}
  text={sender}
  {time}
  {count}
  folded={collapsed}
  testId="phone-notification"
  {onopen}
  {onhide}
  {onhold}
>
  {#snippet picture()}<PhoneAvatar {party} {assets} size="large" />{/snippet}
</CornerNotification>

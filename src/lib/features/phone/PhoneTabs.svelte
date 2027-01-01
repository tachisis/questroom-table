<!--
@component
Bottom bar of the phone. In the phone of the master «Новое сообщение» stands between the two sections.

**Use for:** the phone only.

**Not for:** any other bar of sections (BottomTabs).
-->

<script lang="ts">
  import BottomTabs, { type BottomTab } from '../../ui/BottomTabs.svelte'

  type Target = 'messages' | 'compose' | 'contacts'

  interface Props {
    current: string
    unread?: number
    canCompose?: boolean
    onselect: (target: Target) => void
  }

  let { current, unread = 0, canCompose = false, onselect }: Props = $props()

  const tabs = $derived<BottomTab<Target>[]>([
    { id: 'messages', icon: 'message', label: 'Переписки', count: unread },
    ...(canCompose ? [{ id: 'compose', icon: 'plus', label: 'Новое сообщение' } as const] : []),
    { id: 'contacts', icon: 'person', label: 'Контакты' },
  ])
</script>

<BottomTabs {tabs} {current} label="Разделы телефона" testIdPrefix="phone-tab" {onselect} />

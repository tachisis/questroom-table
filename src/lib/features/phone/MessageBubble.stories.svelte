<script module lang="ts">
  import type { ComponentProps } from 'svelte'
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import MessageBubble from './MessageBubble.svelte'

  const incoming = { id: '1', body: 'Не ходи к воротам', created_at: '2026-12-22T18:44:00Z', outgoing: false }
  const outgoing = { ...incoming, body: 'Кто это?\nОтветь', outgoing: true }

  const { Story } = defineMeta({
    title: 'Телефон/MessageBubble',
    id: 'phone-messagebubble',
    component: MessageBubble,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    render: template,
    argTypes: { status: { control: 'inline-radio', options: ['sent', 'sending', 'failed'] } },
    args: { message: outgoing, status: 'sent', deletable: false, confirming: false },
  })
</script>

{#snippet template(args: ComponentProps<typeof MessageBubble>)}
  <div style="display: flex; flex-direction: column; gap: 8px; padding: 14px 12px">
    <MessageBubble {...args} />
  </div>
{/snippet}

<Story name="Входящее" args={{ message: incoming }} />
<Story name="Исходящее" />
<Story name="Отправляется" args={{ status: 'sending' }} />
<Story name="Не отправлено" args={{ status: 'failed' }} />
<Story name="Можно удалить (наведи)" args={{ deletable: true }} />
<Story name="Подтверждение удаления" args={{ deletable: true, confirming: true }} />

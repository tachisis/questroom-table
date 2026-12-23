import type { Page, WebSocketRoute } from '@playwright/test'

// Realtime for one page: every channel joins at once, and the test sends table events itself.
// Call it before the page opens. Requests to the tables are mocked separately.
export async function mockRealtime(page: Page) {
  const emitters: ((table: string, record: Record<string, unknown>, type: string) => void)[] = []

  function serve(socket: WebSocketRoute) {
    socket.onMessage((raw) => {
      if (typeof raw !== 'string') return
      // Phoenix protocol, both serializers: objects (1.0.0) and arrays (2.0.0)
      const message = JSON.parse(raw)
      const isArray = Array.isArray(message)
      const [joinRef, ref, topic, event, payload] = isArray
        ? message
        : [message.join_ref, message.ref, message.topic, message.event, message.payload]
      const push = (name: string, body: unknown, replyTo: string | null = null) =>
        socket.send(
          JSON.stringify(
            isArray
              ? [joinRef, replyTo, topic, name, body]
              : { join_ref: joinRef, ref: replyTo, topic, event: name, payload: body },
          ),
        )
      if (event !== 'phx_join') return push('phx_reply', { status: 'ok', response: {} }, ref)

      const bindings: { id: number; table?: string }[] = (payload.config?.postgres_changes ?? []).map(
        (item: object, index: number) => ({ ...item, id: index + 1 }),
      )
      push('phx_reply', { status: 'ok', response: { postgres_changes: bindings } }, ref)
      emitters.push((table, record, type) => {
        const ids = bindings.filter((binding) => binding.table === table).map(({ id }) => id)
        if (!ids.length) return
        push('postgres_changes', {
          ids,
          data: {
            schema: 'public',
            table,
            type,
            commit_timestamp: new Date().toISOString(),
            columns: [],
            record,
            errors: null,
          },
        })
      })
    })
  }

  await page.routeWebSocket(/\/realtime\/v1\/websocket/, serve)
  return {
    insert(table: string, record: Record<string, unknown>) {
      for (const emit of emitters) emit(table, record, 'INSERT')
    },
    update(table: string, record: Record<string, unknown>) {
      for (const emit of emitters) emit(table, record, 'UPDATE')
    },
  }
}

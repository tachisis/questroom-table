<script lang="ts" module>
  export interface PlayedLocation {
    sceneId: string
    id: string
    title: string
    // The map that players saw on the table and that is still closed in «Материалы»
    map: { id: string; label: string } | null
  }
</script>

<script lang="ts">
  // After «Завершить сцену»: open its location to players in «Материалы»? (docs/materials.md, «Напоминание после сцены»)
  import { setLocationMapOpen, setLocationOpen } from '../../repositories/locations.ts'
  import { supabase } from '../../supabase/client.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'

  let { location, onclose }: { location: PlayedLocation; onclose: () => void } = $props()
  let withMap = $state(true)
  let busy = $state(false)
  let failed = $state(false)

  async function openLocation() {
    if (busy) return
    busy = true
    failed = false
    try {
      // The map first: a location that opens without it would look finished
      if (location.map && withMap) await setLocationMapOpen(supabase, location.map.id, true)
      await setLocationOpen(supabase, location.id, true)
      onclose()
    } catch (error) {
      console.error(error)
      failed = true
    } finally {
      busy = false
    }
  }
</script>

<div class="table-open-location" role="region" aria-label="Материалы" data-testid="table-open-location">
  <div>
    <p>Локация «{location.title}» скрыта от игроков в материалах. Открыть её?</p>
    {#if location.map}
      <CheckboxField bind:checked={withMap} disabled={busy} data-testid="table-open-location-map">
        И карту «{location.map.label}», которую игроки видели на столе
      </CheckboxField>
    {/if}
    {#if failed}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="table-open-location-error">
        Не получилось открыть. Проверь связь и попробуй ещё раз.
      </StatusMessage>
    {/if}
  </div>
  <SecondaryButton data-testid="table-open-location-confirm" disabled={busy} onclick={() => void openLocation()}>
    Открыть игрокам
  </SecondaryButton>
  <SecondaryButton data-testid="table-open-location-dismiss" disabled={busy} onclick={onclose}>
    Не сейчас
  </SecondaryButton>
</div>

<style>
  .table-open-location {
    /* above the shadow of the waiting view */
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    padding: 12px 16px;
    background: var(--surface-panel);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 40%, transparent);

    > div {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-right: 8px;
    }

    p {
      margin: 0;
      color: var(--text);
      font: 400 13px/1.45 var(--font-text);
      text-wrap: pretty;
    }
  }
</style>

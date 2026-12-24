<script lang="ts" module>
  import { getHiddenSceneParts, type HiddenSceneParts } from '../../repositories/locations.ts'
  import { supabase } from '../../supabase/client.ts'

  export interface SceneStartQuestion {
    sceneId: string
    parts: HiddenSceneParts
  }

  export const MAP_LEFT_HIDDEN = 'Сцена идёт, но карту открыть не получилось. Открой её глазом в панели мастера.'

  // null: players already see the location and the map, start at once
  export async function askBeforeSceneStart(sceneId: string): Promise<SceneStartQuestion | null> {
    const parts = await getHiddenSceneParts(supabase, sceneId)
    return parts && { sceneId, parts }
  }
</script>

<script lang="ts">
  // Before a scene whose location or map players do not see (docs/materials.md, «Запуск сцены со скрытой локацией»)
  import { setLocationMapOpen } from '../../repositories/locations.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'

  interface Props {
    parts: HiddenSceneParts
    // Resolves to false when the scene has not started: the section shows why
    onstart: () => Promise<boolean>
    // The section shows the access of the map as well: it opens the map itself
    openMap?: (mapId: string) => Promise<void>
    // The scene runs, but its map stays hidden
    onmapfailed: (error: unknown) => void
    onclose: () => void
  }
  let {
    parts,
    onstart,
    openMap = (mapId) => setLocationMapOpen(supabase, mapId, true),
    onmapfailed,
    onclose,
  }: Props = $props()
  let withMap = $state(false)
  let busy = $state(false)

  async function start() {
    if (busy) return
    busy = true
    // Kept: the start takes the window away together with its data
    const mapId = withMap ? parts.closedMap?.id : undefined
    // The scene first: a scene that did not start must not give its map away
    if ((await onstart()) && mapId) await openMap(mapId).catch(onmapfailed)
    onclose()
  }
</script>

<OverlayDialog
  title={parts.location.isOpen ? 'Карта скрыта от игроков' : 'Локация откроется игрокам'}
  width={480}
  testId="scene-start"
  onclose={() => !busy && onclose()}
>
  {#if !parts.location.isOpen}
    <p class="scene-start-text" data-testid="scene-start-location">
      Локация «{parts.location.title}» сейчас скрыта. После запуска игроки увидят её в «Материалах»: название, описание,
      открытые карты и фото.
    </p>
  {/if}
  {#if parts.closedMap}
    <div class="scene-start-map">
      <CheckboxField bind:checked={withMap} disabled={busy} data-testid="scene-start-map">
        Показать игрокам карту «{parts.closedMap.label}»
      </CheckboxField>
      <StatusMessage>
        {withMap ? 'Карта откроется на столе и в «Материалах».' : 'Сейчас она скрыта: на столе её увидишь только ты.'}
      </StatusMessage>
    </div>
  {/if}
  <div class="scene-start-actions">
    <PrimaryButton disabled={busy} data-testid="scene-start-confirm" onclick={() => void start()}>
      <span>{busy ? 'Запускаем…' : 'Запустить'}</span>
    </PrimaryButton>
    <SecondaryButton disabled={busy} data-testid="scene-start-cancel" onclick={onclose}>Отмена</SecondaryButton>
  </div>
</OverlayDialog>

<style>
  .scene-start-text {
    margin: 0;
    font: 400 14px/1.45 var(--font-text);
    text-wrap: pretty;
  }

  .scene-start-map {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .scene-start-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }
</style>

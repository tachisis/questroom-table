<script lang="ts">
  import {
    setLocationInMaterials,
    setLocationMapOpen,
    setLocationOpen,
    type MaterialLocation,
  } from '../../repositories/locations.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { countLabel } from '../scene-editor/format.ts'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { describeError } from './describe-error.ts'
  import MaterialsAccess from './MaterialsAccess.svelte'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    location: MaterialLocation
    isMaster: boolean
    assets: TableAssetUrls
    reload: () => Promise<void>
    onzoom: (key: string) => void
    onedit: () => void
    onclose: () => void
  }
  let { location, isMaster, assets, reload, onzoom, onedit, onclose }: Props = $props()

  let busy = $state(false)
  let error = $state('')

  const accessText = $derived.by(() => {
    const total = location.maps.length
    const open = location.maps.filter((map) => map.is_open_to_players).length
    if (!total) return location.isOpen ? 'Карт пока нет' : 'Когда откроешь, игроки увидят название, фон и описание'
    const count = `${countLabel(open, ['карту', 'карты', 'карт'])} из ${total}`
    if (location.isOpen) return open ? `Игроки видят ${count}` : 'Карты игроки не видят'
    return open ? `Когда откроешь, игроки увидят ${count}` : 'Когда откроешь, карты останутся скрыты'
  })

  async function apply(change: () => Promise<void>) {
    if (busy) return
    busy = true
    error = ''
    try {
      await change()
      await reload()
    } catch (cause) {
      error = describeError(cause)
    } finally {
      busy = false
    }
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="materials-view-title"
  data-testid="materials-view"
  data-location-id={location.id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <h2 class="materials-title" id="materials-view-title" data-testid="materials-view-title">{location.title}</h2>
    <div class="materials-tools">
      {#if isMaster}
        <IconButton icon="edit" label="Редактировать" data-testid="materials-edit" onclick={onedit} />
      {/if}
      <IconButton icon="close" label="Закрыть" data-testid="materials-close" onclick={onclose} />
    </div>
  </header>
  <div class="materials-scroll">
    {#if location.backgroundPath}
      <MaterialsShot
        url={assets.url('location-backgrounds', location.backgroundPath)}
        label="Фон: открыть крупно"
        ratio={isMaster ? '3 / 1' : '16 / 9'}
        data-testid="materials-background"
        onclick={() => onzoom('background')}
      />
    {/if}
    {#if isMaster}
      <MaterialsAccess
        isOpen={location.isOpen}
        text={accessText}
        {busy}
        ontoggle={() => void apply(() => setLocationOpen(supabase, location.id, !location.isOpen))}
      />
    {/if}
    {#if location.description}
      <section class="materials-field">
        <FieldLabel as="h3">Описание</FieldLabel>
        <p class="materials-text" data-testid="materials-description">{location.description}</p>
      </section>
    {/if}
    {#if location.maps.length}
      <section class="materials-field">
        <FieldLabel as="h3">Карты</FieldLabel>
        <div class="materials-view-maps">
          {#each location.maps as map (map.id)}
            <div data-testid="materials-map" data-map-id={map.id} data-open={map.is_open_to_players}>
              <MaterialsShot
                url={assets.url('location-maps', map.storage_path)}
                label="Открыть карту крупно: {map.label}"
                concealed={isMaster && !map.is_open_to_players}
                tag={isMaster && !map.is_open_to_players ? 'Скрыта от игроков' : undefined}
                onclick={() => onzoom(map.id)}
              />
              <div class="materials-view-map-row">
                <span>{map.label}</span>
                {#if isMaster}
                  <IconButton
                    icon={map.is_open_to_players ? 'eye' : 'eye-off'}
                    label="{map.is_open_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}: {map.label}"
                    data-testid="materials-map-access"
                    disabled={busy}
                    onclick={() => void apply(() => setLocationMapOpen(supabase, map.id, !map.is_open_to_players))}
                  />
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
    {#if isMaster && location.notes}
      <section class="materials-field">
        <FieldLabel as="h3">
          <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
        </FieldLabel>
        <p class="materials-text" data-testid="materials-notes">{location.notes}</p>
      </section>
    {/if}
  </div>
  {#if isMaster}
    <footer class="materials-foot">
      <StatusMessage
        tone={error ? 'error' : 'hint'}
        icon={error ? 'alert' : undefined}
        aria-live="polite"
        data-testid="materials-view-message"
      >
        {error || 'Убранную локацию можно вернуть в редакторе сцен.'}
      </StatusMessage>
      <ConfirmButton
        label="Убрать из материалов"
        question="Точно убрать?"
        data-testid="materials-remove"
        disabled={busy}
        onconfirm={() => void apply(() => setLocationInMaterials(supabase, location.id, false))}
      />
    </footer>
  {/if}
</aside>

<style>
  .materials-view-maps {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 12px;

    > div {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  }

  .materials-view-map-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 32px;

    > span {
      min-width: 0;
      overflow-wrap: anywhere;
    }
  }
</style>

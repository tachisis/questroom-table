<script lang="ts">
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SaveButton from '../../ui/SaveButton.svelte'
  import type { SaveState } from '../../ui/save-state.ts'
  import SelectField from '../../ui/SelectField.svelte'
  import type {
    LocationOption,
    SummaryAction,
    SummaryCopy,
    SummaryPreview,
    SummaryStatus,
    SummaryUsage,
  } from './types.ts'
  import { SCENE_STATUS_LABELS } from './format.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import ViewAsPicker from '../../view-as/ViewAsPicker.svelte'

  interface Props {
    heading: string
    status: SummaryStatus
    composition: string
    preview: SummaryPreview | null
    usage: SummaryUsage | null
    saveState: SaveState | null
    // Why the form cannot be saved yet
    saveBlockedReason: string
    busy: boolean
    showDelete: boolean
    deleteBlockedReason: string
    deleteArmed: boolean
    action: SummaryAction | null
    copy: SummaryCopy | null
    copyLocationId: string
    locations: LocationOption[]
    showTableLink: boolean
    // A saved scene that is ready or on the table
    showViewAs: boolean
    // A draft has nothing to delete yet: cancelling it stands in the same place
    showDiscardDraft: boolean
    showDiscardChanges: boolean
    onSave: () => void
    onDelete: () => void
    onStart: () => void
    onViewAs: (profileId: string) => void
    onRestore: () => void
    onCopy: () => void
    onCreateLocation: () => void
    onDiscard: () => void
  }
  let {
    heading,
    status,
    composition,
    preview,
    usage,
    saveState,
    saveBlockedReason,
    busy,
    showDelete,
    deleteBlockedReason,
    deleteArmed,
    action,
    copy,
    copyLocationId = $bindable(),
    locations,
    showTableLink,
    showViewAs,
    showDiscardDraft,
    showDiscardChanges,
    onSave,
    onDelete,
    onStart,
    onViewAs,
    onRestore,
    onCopy,
    onCreateLocation,
    onDiscard,
  }: Props = $props()

  const STATUS_LABELS: Record<SummaryStatus, string> = { ...SCENE_STATUS_LABELS, draft: 'черновик', none: '' }
</script>

<aside class="scene-editor-pane scene-editor-summary" data-testid="scene-editor-summary" aria-label="Сводка и действия">
  <span class="iridescent-border" aria-hidden="true"></span>
  <div class="scene-editor-summary-inner scene-editor-scroll">
    <div class="scene-editor-summary-heading">
      <BlockTitle data-testid="scene-editor-summary-title">{heading}</BlockTitle>
      {#if status !== 'none'}
        <span
          class="scene-editor-summary-status"
          data-testid="scene-editor-entity-status"
          data-entity-status={status}
          data-tone={status}
        >
          <i aria-hidden="true"></i>{STATUS_LABELS[status]}
        </span>
      {/if}
    </div>
    {#if composition}
      <p class="scene-editor-summary-composition" data-testid="scene-editor-summary-composition">{composition}</p>
    {/if}

    {#if preview}
      <div class="scene-editor-summary-preview" data-testid="scene-editor-summary-preview">
        {#if preview.mapLabel}
          {#if preview.mapUrl}<img src={preview.mapUrl} alt="" />{/if}
          <span class="scene-editor-summary-map-tag">
            <b aria-hidden="true"></b>Карта · <span>{preview.mapLabel}</span>
          </span>
        {:else}
          <span class="scene-editor-summary-preview-empty">Карта не выбрана</span>
        {/if}
      </div>
      <p class="scene-editor-summary-line" class:is-muted={!preview.sceneLineText.trim()}>
        <span>{preview.sceneLineText.trim() || 'Строка сцены пока пустая'}</span>
      </p>
    {/if}

    {#if usage}
      <FieldLabel as="p"><span>{usage.label} · <b>{usage.items.length}</b></span></FieldLabel>
      {#if usage.items.length}
        <ul class="scene-editor-summary-usage" data-testid="scene-editor-summary-usage">
          {#each usage.items as item (item.id)}
            <li>
              <span>{item.title}</span><i class:is-live={item.status === 'active'}>
                {SCENE_STATUS_LABELS[item.status]}
              </i>
            </li>
          {/each}
        </ul>
      {:else}
        <StatusMessage>Ни в одной сцене.</StatusMessage>
      {/if}
    {/if}

    <div class="scene-editor-summary-grow"></div>

    {#if saveState || showDelete}
      <div class="scene-editor-summary-actions">
        {#if saveState}
          <SaveButton
            wide
            primary={showDiscardDraft}
            state={saveState}
            data-testid="scene-editor-save-button"
            data-no-blur-save="true"
            disabled={busy}
            onsave={onSave}
          />
        {/if}
        {#if showDelete}
          <SecondaryButton
            wide
            tone={deleteArmed ? 'confirm' : 'danger'}
            data-testid="scene-editor-delete-button"
            data-armed={deleteArmed}
            data-no-blur-save="true"
            disabled={!!deleteBlockedReason || busy}
            onclick={onDelete}
          >
            {deleteArmed ? 'Точно удалить?' : 'Удалить'}
          </SecondaryButton>
        {:else if showDiscardDraft}
          <SecondaryButton
            wide
            tone="danger"
            data-testid="scene-editor-discard-button"
            data-no-blur-save="true"
            disabled={busy}
            onclick={onDiscard}
          >
            Отменить черновик
          </SecondaryButton>
        {/if}
      </div>
    {/if}
    {#if saveBlockedReason}
      <p class="scene-editor-summary-note" data-testid="scene-editor-save-note">
        <Icon name="info" /><span>{saveBlockedReason}</span>
      </p>
    {/if}
    {#if showDiscardChanges}
      <button
        class="scene-editor-summary-discard"
        data-testid="scene-editor-discard-button"
        data-no-blur-save="true"
        type="button"
        onclick={onDiscard}
      >
        Отменить изменения
      </button>
    {/if}
    {#if showDelete && deleteBlockedReason}
      <p class="scene-editor-summary-note" data-testid="scene-editor-delete-note">
        <Icon name="lock" /><span>{deleteBlockedReason}</span>
      </p>
    {:else if deleteArmed}
      <p class="scene-editor-summary-note is-error" data-testid="scene-editor-delete-note">
        <Icon name="alert" /><span>Удаление окончательное: восстановить не получится.</span>
      </p>
    {/if}

    {#if showViewAs && profiles.players.length}
      <ViewAsPicker
        players={profiles.players}
        hint={status === 'ready' ? 'Как сцену увидят после запуска, в новой вкладке' : undefined}
        onselect={onViewAs}
      />
    {/if}
    {#if action}
      <div class="scene-editor-summary-launch">
        <PrimaryButton
          data-testid={action.kind === 'start' ? 'scene-editor-start-button' : 'scene-editor-restore-button'}
          data-no-blur-save="true"
          disabled={action.disabled || busy}
          aria-describedby={action.note ? 'scene-editor-action-note' : undefined}
          onclick={action.kind === 'start' ? onStart : onRestore}
        >
          <Icon name={action.kind === 'start' ? 'play' : 'restore'} filled={action.kind === 'start'} />
          <span>{action.kind === 'start' ? 'Запустить сцену' : 'Восстановить на стол'}</span>
        </PrimaryButton>
      </div>
      {#if action.note}
        <p
          class="scene-editor-summary-note is-info"
          id="scene-editor-action-note"
          data-testid="scene-editor-action-note"
        >
          <Icon name="info" /><span>{action.note}</span>
        </p>
      {/if}
    {/if}
    {#if copy}
      <div class="scene-editor-summary-copy">
        {#if copy.needsLocation}
          <p class="scene-editor-summary-note" data-testid="scene-editor-deleted-location">
            <Icon name="lock" /><span>Локация этой сцены удалена, восстановить её нельзя.</span>
          </p>
          {#if locations.length}
            <SelectField
              aria-label="Локация копии"
              data-testid="scene-editor-copy-location"
              disabled={copy.disabled}
              bind:value={copyLocationId}
            >
              <option value="">Выбери локацию для копии</option>
              {#each locations as location (location.id)}<option value={location.id}>{location.title}</option>{/each}
            </SelectField>
          {:else}
            <SecondaryButton wide data-testid="scene-editor-copy-create-location" onclick={onCreateLocation}>
              Для копии нужна локация: создать
            </SecondaryButton>
          {/if}
        {/if}
        <SecondaryButton
          wide
          data-testid="scene-editor-copy-button"
          data-no-blur-save="true"
          disabled={copy.disabled || busy || (copy.needsLocation && !copyLocationId)}
          onclick={onCopy}
        >
          <Icon name="copy" />Создать копию
        </SecondaryButton>
        {#if copy.error}
          <StatusMessage tone="error" icon="alert" role="alert" data-testid="scene-editor-copy-error">
            {copy.error}
          </StatusMessage>
        {/if}
      </div>
    {/if}
    {#if showTableLink}
      <SecondaryButton href="#/table" wide data-testid="scene-editor-open-table">
        <b class="scene-editor-summary-live-dot" aria-hidden="true"></b>Открыть игровой стол
      </SecondaryButton>
    {/if}
  </div>
</aside>

<style>
  .scene-editor-summary-inner {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: -4px;
    padding: 4px;
  }

  .scene-editor-summary-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .scene-editor-summary-status {
    flex: none;
    height: 24px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--text-muted);
    }
  }

  .scene-editor-summary-status[data-tone='active'] {
    background: var(--surface-selected);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 50%, transparent);
    color: var(--red-text);

    i {
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }
  }

  .scene-editor-summary-status[data-tone='ready'] {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--cyan-text);

    i {
      background: var(--cyan);
      box-shadow: 0 0 6px var(--cyan);
    }
  }

  .scene-editor-summary-composition {
    margin: 0;
    color: var(--text);
    font: 400 13px/1.45 var(--font-mono);
  }

  .scene-editor-summary-preview {
    position: relative;
    flex: none;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background:
      linear-gradient(color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      linear-gradient(90deg, color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      var(--bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent);

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .scene-editor-summary-map-tag {
    position: absolute;
    top: 8px;
    left: 8px;
    max-width: calc(100% - 16px);
    display: flex;
    align-items: center;
    gap: 8px;
    overflow: hidden;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    b {
      flex: none;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }

    span {
      overflow: hidden;
      color: var(--cyan-text);
      text-overflow: ellipsis;
    }
  }

  .scene-editor-summary-preview-empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .scene-editor-summary-line {
    flex: none;
    margin: -16px 0 0;
    padding: 10px 12px;
    border-top: 1px solid var(--red-deep);
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text);
    font: 400 13px/1.4 var(--font-mono);

    span {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      line-clamp: 3;
    }
  }

  .scene-editor-summary-line.is-muted {
    color: var(--text-muted);
  }

  .scene-editor-summary-usage {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: -8px 0 0;
    padding: 0;
    list-style: none;

    li {
      min-height: 32px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 8px;
      background: var(--surface-input);
      box-shadow: inset 0 0 0 1px var(--line);
      color: var(--text);
      font: 400 13px/1.2 var(--font-text);
    }

    span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    i {
      flex: none;
      color: var(--text-muted);
      font: 500 11px/1 var(--font-mono);
      font-style: normal;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    i.is-live {
      color: var(--red-text);
    }
  }

  .scene-editor-summary-grow {
    flex: 1;
    min-height: 8px;
  }

  /* One under another: the narrow column has no room for «Отменить черновик» next to «Сохранение» */
  .scene-editor-summary-actions {
    position: relative;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .scene-editor-summary-discard {
    align-self: flex-start;
    margin-top: -8px;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    font: 400 13px/1.2 var(--font-text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .scene-editor-summary-discard:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .scene-editor-summary-note {
    flex: none;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: -8px 0 0;
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
    text-wrap: pretty;

    :global(.icon) {
      margin-top: 2px;
    }
  }

  .scene-editor-summary-note.is-info {
    color: var(--cyan-text);
  }

  .scene-editor-summary-note.is-error {
    color: var(--red-text);
  }

  .scene-editor-summary-launch {
    flex: none;

    :global(.primary-button) {
      width: 100%;
      padding: 0 12px;
      gap: 8px;
      letter-spacing: 0.12em;
      white-space: nowrap;
    }
  }

  .scene-editor-summary-copy {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .scene-editor-summary-note {
      margin: 0;
    }
  }

  .scene-editor-summary-live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--red);
    box-shadow: 0 0 6px var(--red);
  }

  @media (hover: hover) {
    .scene-editor-summary-discard:hover {
      color: var(--text-strong);
    }
  }
</style>

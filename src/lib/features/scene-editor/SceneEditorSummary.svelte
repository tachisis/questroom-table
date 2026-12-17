<script lang="ts">
  import PrimaryButton from '../../ui/PrimaryButton.svelte'

  interface SummaryCount {
    value: number
    label: string
  }
  interface Props {
    draftOpen: boolean
    isNewDraft: boolean
    isDirty: boolean
    saveStatus: string
    entityStatus: string | null
    title: string
    fallbackTitle: string
    summaryLabel: string
    summaryValue: string
    summaryCounts: SummaryCount[]
    readOnly: boolean
    saving: boolean
    canSave: boolean
    onSave: () => void
    onStart: () => void
    onRestore: () => void
    onDelete: () => void
    onDiscardDraft: () => void
  }
  let {
    draftOpen,
    isNewDraft,
    isDirty,
    saveStatus,
    entityStatus,
    title,
    fallbackTitle,
    summaryLabel,
    summaryValue,
    summaryCounts,
    readOnly,
    saving,
    canSave,
    onSave,
    onStart,
    onRestore,
    onDelete,
    onDiscardDraft,
  }: Props = $props()
</script>

<aside class="scene-editor-summary" data-testid="scene-editor-summary" aria-label="Сводка и действия">
  <header class="scene-editor-summary-heading">
    <p class="scene-editor-eyebrow">СВОДКА</p>
    <h2 data-testid="scene-editor-summary-title">{title || fallbackTitle}</h2>
  </header>

  <div class="scene-editor-summary-card" data-testid="scene-editor-summary-card">
    <span class="scene-editor-summary-label" data-testid="scene-editor-summary-label">{summaryLabel}</span>
    <strong data-testid="scene-editor-summary-value">{summaryValue}</strong>
    <div class="scene-editor-summary-divider"></div>
    <div class="scene-editor-summary-counts" data-testid="scene-editor-summary-counts">
      {#each summaryCounts as item (item.label)}
        <span><b>{item.value}</b> {item.label}</span>
      {/each}
    </div>
  </div>

  <div class="scene-editor-save-state" data-testid="scene-editor-save-state">
    <span class="scene-editor-save-dot" aria-hidden="true"></span>
    <span>{saveStatus}</span>
  </div>

  <div class="scene-editor-summary-actions">
    <PrimaryButton
      data-testid="scene-editor-save-button"
      data-no-blur-save="true"
      size="medium"
      disabled={!canSave || saving || readOnly}
      loading={saving}
      onclick={onSave}
    >
      <span>Сохранить</span>
    </PrimaryButton>
    {#if entityStatus === 'ready'}
      <button
        class="scene-editor-secondary-action"
        data-testid="scene-editor-start-button"
        type="button"
        disabled={saving}
        onclick={onStart}
      >
        Запустить сцену
      </button>
    {:else if entityStatus === 'completed'}
      <button
        class="scene-editor-secondary-action"
        data-testid="scene-editor-restore-button"
        type="button"
        disabled={saving}
        onclick={onRestore}
      >
        Восстановить на стол
      </button>
    {/if}
    <button
      class="scene-editor-secondary-action is-danger"
      data-testid="scene-editor-delete-button"
      type="button"
      disabled={!entityStatus || entityStatus === 'active' || saving}
      onclick={onDelete}
    >
      Удалить
    </button>
  </div>

  {#if draftOpen && (isNewDraft || isDirty)}
    <button
      class="scene-editor-discard-action"
      data-testid="scene-editor-discard-button"
      data-no-blur-save="true"
      type="button"
      onclick={onDiscardDraft}
    >
      {isNewDraft ? 'Отменить черновик' : 'Отменить изменения'}
    </button>
  {/if}

  <footer class="scene-editor-summary-footer">
    <span>СТАТУС</span>
    <span
      class="scene-editor-status-ready"
      data-testid="scene-editor-entity-status"
      data-entity-status={entityStatus ?? 'none'}
    >
      {entityStatus?.toUpperCase() ?? '—'}
    </span>
  </footer>
</aside>

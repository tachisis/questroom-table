<script lang="ts">
  // «Правила»: everyone reads, the master edits one section at a time (docs/world-and-rules.md)
  import { onMount, type Snippet } from 'svelte'
  import {
    deleteRuleSection,
    listRuleSections,
    moveRuleSection,
    saveRuleSection,
    type RuleSection,
  } from '../../repositories/world.ts'
  import { MaterialsFeed } from '../../stores/materials-feed.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { describeError } from './describe-error.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsListState from './MaterialsListState.svelte'
  import MaterialsSaveActions from './MaterialsSaveActions.svelte'
  import MaterialsTextFields from './MaterialsTextFields.svelte'
  import RulesText from './RulesText.svelte'
  import { TextDraft } from './text-draft.svelte.ts'

  let { isMaster, guard, tabs }: { isMaster: boolean; guard: LeaveGuard; tabs: Snippet } = $props()

  const feed = new MaterialsFeed<RuleSection[]>(() => listRuleSections(supabase))
  onMount(() => feed.start())
  const sections = $derived(feed.data ?? [])

  let draft = $state.raw<TextDraft | null>(null)
  let busy = $state(false)
  let error = $state('')
  // A new section, or an edited one that has been deleted on another device: the text must stay on the screen
  const isDraftLast = $derived(!!draft && !sections.some((section) => section.id === draft?.id))

  $effect(() => {
    const edited = draft
    if (!edited) return
    return guard.watch({
      isBusy: () => edited.form.saving,
      isDirty: () => edited.form.isDirty,
      errors: () => [edited.form.error],
      save: edited.form.save,
      discard: edited.form.discard,
      canSaveOnLeave: () => edited.form.canSaveOnLeave,
      hasRefusedTexts: () => !!edited.form.error,
    })
  })

  function editSection(section?: RuleSection) {
    guard.leave(() => {
      error = ''
      // Everyone reads a section as soon as it exists: a new one waits for the button
      draft = new TextDraft(section, {
        createsItself: false,
        isSeenByPlayers: () => true,
        write: (id, texts) => saveRuleSection(supabase, id, texts),
        reload: feed.reload,
      })
    })
  }

  async function apply(change: () => Promise<void>) {
    if (busy) return
    busy = true
    error = ''
    try {
      await change()
    } catch (cause) {
      error = describeError(cause)
    } finally {
      await feed.reload()
      busy = false
    }
  }
</script>

{#snippet addButton()}
  <PrimaryButton size="small" data-testid="materials-add" onclick={() => editSection()}>
    <Icon name="plus" /><span>Добавить раздел</span>
  </PrimaryButton>
{/snippet}

{#snippet sectionActions(section: RuleSection, index: number)}
  <div class="materials-tools">
    <IconButton
      icon="up"
      label="Выше: {section.title}"
      data-testid="rules-section-up"
      disabled={busy || index === 0}
      onclick={() => void apply(() => moveRuleSection(supabase, section.id, -1))}
    />
    <IconButton
      icon="down"
      label="Ниже: {section.title}"
      data-testid="rules-section-down"
      disabled={busy || index === sections.length - 1}
      onclick={() => void apply(() => moveRuleSection(supabase, section.id, 1))}
    />
    <IconButton
      icon="edit"
      label="Редактировать: {section.title}"
      data-testid="rules-section-edit"
      disabled={busy}
      onclick={() => editSection(section)}
    />
    <ConfirmButton
      label="Удалить"
      about={section.title}
      data-testid="rules-section-delete"
      disabled={busy}
      onconfirm={() => void apply(() => deleteRuleSection(supabase, section.id))}
    />
  </div>
{/snippet}

{#snippet sectionForm()}
  {#if draft}
    <form
      class="materials-rules-form"
      data-testid="rules-section-form"
      onsubmit={(event) => event.preventDefault()}
      {@attach draft.form.attach}
    >
      <MaterialsTextFields
        {draft}
        titlePlaceholder="Например, «Как бросать»"
        titleError="Без заголовка раздел не сохраняется."
        bodyPlaceholder="Сохранённый текст сразу увидят все"
      />
      <div class="materials-foot-actions">
        <MaterialsSaveActions form={draft.form} name="materials" onclose={() => guard.leave(() => (draft = null))} />
      </div>
    </form>
  {/if}
{/snippet}

{#snippet newSectionForm()}
  {#if isDraftLast}<div {@attach (node) => node.scrollIntoView({ block: 'nearest' })}>{@render sectionForm()}</div>{/if}
{/snippet}

<div class="materials-pane">
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    {@render tabs()}
    {#if isMaster && (sections.length || draft)}{@render addButton()}{/if}
  </header>
  {#if error}
    <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-view-message">{error}</StatusMessage>
  {/if}
  <MaterialsListState
    loadingText="Загружаем правила…"
    errorTitle="Правила не загрузились"
    emptyTitle={isMaster ? 'Правил пока нет' : 'Мастер ещё не записал правила'}
    emptyText={isMaster ? 'Напиши, как бросать кубик и что значат показатели. Игроки увидят текст сразу.' : undefined}
    loaded={feed.data !== null}
    failed={feed.failed}
    empty={sections.length === 0 && !draft}
    action={isMaster ? addButton : undefined}
    onretry={feed.retry}
  >
    <RulesText
      {sections}
      actions={isMaster ? sectionActions : undefined}
      editedId={draft?.id}
      editor={sectionForm}
      ending={newSectionForm}
    />
  </MaterialsListState>
</div>

<style>
  .materials-rules-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
    background: color-mix(in srgb, var(--bg) 60%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
  }
</style>

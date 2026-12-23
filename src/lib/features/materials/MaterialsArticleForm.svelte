<script lang="ts">
  // Texts wait for «Сохранить»; the picture is saved at once, after the article exists (docs/world-and-rules.md)
  import { untrack } from 'svelte'
  import { replaceWorldArticleImage, saveWorldArticle, type WorldArticle } from '../../repositories/world.ts'
  import { supabase } from '../../supabase/client.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsImageField from './MaterialsImageField.svelte'
  import MaterialsTextFields from './MaterialsTextFields.svelte'
  import { TextDraft } from './text-draft.svelte.ts'

  interface Props {
    // The texts the form starts with
    initial: WorldArticle | undefined
    // The article as the server has it now; undefined until the first save
    article: WorldArticle | undefined
    imageUrl: string | null
    guard: LeaveGuard
    oncreated: (id: string) => void
    reload: () => Promise<void>
    onzoom: () => void
    onclose: () => void
  }
  let { initial, article, imageUrl, guard, oncreated, reload, onzoom, onclose }: Props = $props()

  const isNew = untrack(() => !initial)
  const draft = new TextDraft(
    untrack(() => initial),
    async (id, texts) => {
      const savedId = await saveWorldArticle(supabase, id, texts)
      if (!id) oncreated(savedId)
      await reload()
      return savedId
    },
  )
  let imageBusy = $state(false)
  let imageError = $state('')
  let justSaved = $state(false)

  $effect(() =>
    guard.watch({
      isBusy: () => draft.saving || imageBusy,
      isDirty: () => draft.isDirty,
      hasFailed: () => !!draft.error || !!imageError,
      save: () => draft.save(),
      discard: () => draft.discard(),
    }),
  )

  async function submitForm(event: SubmitEvent) {
    event.preventDefault()
    const isFirstSave = !draft.id
    justSaved = false
    if (!(await draft.save())) return
    // A picture needs a saved article, so the form of a new one stays open for it
    if (isFirstSave) justSaved = true
    else onclose()
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-article-id={draft.id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <BlockTitle id="materials-form-title">{isNew ? 'Новая статья' : 'Редактирование'}</BlockTitle>
    <IconButton icon="close" label="Закрыть" data-testid="materials-close" onclick={onclose} />
  </header>
  <form class="materials-scroll" id="materials-article-form" onsubmit={submitForm}>
    <MaterialsTextFields
      {draft}
      titlePlaceholder="Например, «Организация 1»"
      titleError="Без заголовка статью не сохранить."
      bodyPlaceholder="Что персонажи об этом знают"
    />
    {#if article}
      <MaterialsImageField
        label="Картинка"
        uploadLabel="Загрузить картинку"
        removeLabel="Убрать картинку"
        hasImage={article.image_path !== null}
        url={imageUrl}
        disabled={draft.saving}
        bind:busy={imageBusy}
        bind:error={imageError}
        onreplace={async (file) => {
          const isClean = await replaceWorldArticleImage(supabase, article.id, article.image_path, file)
          await reload()
          return isClean
        }}
        {onzoom}
      />
    {:else if !draft.id}
      <div class="materials-field">
        <FieldLabel as="p">Картинка</FieldLabel>
        <StatusMessage icon="info">Появится после первого сохранения. Форма останется открытой.</StatusMessage>
      </div>
    {/if}
  </form>
  <footer class="materials-foot">
    {#if draft.error}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-form-error">
        {draft.error}
      </StatusMessage>
    {:else if justSaved && !draft.isDirty}
      <StatusMessage tone="info" icon="check" role="status" data-testid="materials-form-saved">
        Сохранено, игроки её пока не видят. Можно добавить картинку.
      </StatusMessage>
    {/if}
    <div class="materials-foot-actions">
      <SecondaryButton
        data-testid="materials-cancel"
        disabled={draft.saving}
        onclick={() => {
          draft.discard()
          onclose()
        }}
      >
        Отмена
      </SecondaryButton>
      <PrimaryButton
        type="submit"
        form="materials-article-form"
        size="small"
        data-testid="materials-save"
        disabled={draft.saving}
      >
        <span>{draft.saving ? 'Сохраняем…' : 'Сохранить'}</span>
      </PrimaryButton>
    </div>
  </footer>
</aside>

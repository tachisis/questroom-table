<script lang="ts">
  // Texts save themselves; so does the picture, once the article exists (docs/autosave.md, docs/world-and-rules.md)
  import { untrack } from 'svelte'
  import { replaceWorldArticleImage, saveWorldArticle, type WorldArticle } from '../../repositories/world.ts'
  import { supabase } from '../../supabase/client.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsImageField from './MaterialsImageField.svelte'
  import MaterialsSaveActions from './MaterialsSaveActions.svelte'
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

  const draft = new TextDraft(
    untrack(() => initial),
    {
      createsItself: true,
      isSeenByPlayers: () => !!article?.is_open_to_players,
      write: async (id, texts) => {
        const savedId = await saveWorldArticle(supabase, id, texts)
        if (!id) oncreated(savedId)
        return savedId
      },
      reload: () => reload(),
    },
  )
  const isNew = draft.form.isNew
  let imageBusy = $state(false)
  let imageError = $state('')

  $effect(() =>
    guard.watch({
      isBusy: () => draft.form.saving || imageBusy,
      isDirty: () => draft.form.isDirty,
      errors: () => [draft.form.error, imageError],
      save: draft.form.save,
      discard: draft.form.discard,
      canSaveOnLeave: () => draft.form.canSaveOnLeave,
      hasRefusedTexts: () => !!draft.form.error,
    }),
  )
</script>

<div
  class="materials-reading"
  role="group"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-article-id={draft.id}
  {@attach draft.form.attach}
>
  <form class="materials-scroll" onsubmit={(event) => event.preventDefault()}>
    <div class="materials-column is-text">
      <BlockTitle id="materials-form-title">{isNew ? 'Новая статья' : 'Редактирование'}</BlockTitle>
      <MaterialsTextFields
        {draft}
        titlePlaceholder="Например, «Организация 1»"
        titleError="Без заголовка статья не сохраняется."
        bodyPlaceholder="Что персонажи об этом знают"
      />
      {#if article}
        <MaterialsImageField
          label="Картинка"
          uploadLabel="Загрузить картинку"
          removeLabel="Убрать картинку"
          hasImage={article.image_path !== null}
          url={imageUrl}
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
          <StatusMessage icon="info">
            Появится, как только статья сохранится: впиши заголовок и выйди из поля.
          </StatusMessage>
        </div>
      {/if}
    </div>
  </form>
  <footer class="materials-foot">
    <MaterialsSaveActions form={draft.form} name="materials" {onclose} />
  </footer>
</div>

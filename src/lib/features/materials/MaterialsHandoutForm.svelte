<script lang="ts">
  // Unlike a location, a handout has nothing to show before its content: the picture waits for «Сохранить» too
  import { onDestroy, untrack } from 'svelte'
  import type { Handout } from '../../repositories/handouts.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { HandoutDraft } from './handout-draft.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsImageViewer from './MaterialsImageViewer.svelte'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    initial: Handout | undefined
    guard: LeaveGuard
    assets: TableAssetUrls
    // Saved: the list is read again and the handout can be shown. hasLeftover: the old picture stayed in Storage.
    onsaved: (id: string, hasLeftover: boolean) => Promise<void>
    onclose: () => void
  }
  let { initial, guard, assets, onsaved, onclose }: Props = $props()

  const isNew = untrack(() => !initial)
  const draft = new HandoutDraft(untrack(() => initial))
  onDestroy(() => draft.dispose())
  let isZoomed = $state(false)
  let input = $state<HTMLInputElement>()
  const imageUrl = $derived(
    typeof draft.picture === 'string' ? assets.url('handout-images', draft.picture) : draft.previewUrl,
  )
  const KINDS = [
    { id: 'text', label: 'Текст' },
    { id: 'picture', label: 'Картинка' },
  ] as const

  $effect(() =>
    guard.watch({
      isBusy: () => draft.saving || draft.preparing,
      isDirty: () => draft.isDirty,
      errors: () => [draft.error, draft.pictureError],
      save,
      discard: () => draft.discard(),
    }),
  )

  async function save(): Promise<boolean> {
    if (!(await draft.save())) return false
    await onsaved(draft.id, draft.hasLeftover)
    return true
  }
</script>

<div
  class="materials-reading"
  role="group"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-handout-id={isNew ? undefined : draft.id}
>
  <form
    class="materials-scroll"
    id="materials-handout-form"
    onsubmit={async (event) => {
      event.preventDefault()
      if (await save()) onclose()
    }}
  >
    <div class="materials-column is-text">
      <BlockTitle id="materials-form-title">{isNew ? 'Новая находка' : 'Редактирование'}</BlockTitle>
      <label class="materials-field">
        <FieldLabel><span>Название</span><span>обязательно</span></FieldLabel>
        <TextInput
          variant="title"
          placeholder="Например, «Записка из кассы»"
          data-testid="materials-title-input"
          bind:value={draft.title}
        />
      </label>
      <div class="materials-field">
        <FieldLabel as="p"><span>Содержимое</span><span>текст или одна картинка</span></FieldLabel>
        <div class="materials-handout-kinds" role="group" aria-label="Содержимое">
          {#each KINDS as { id, label } (id)}
            <TabButton
              selected={draft.kind === id}
              aria-pressed={draft.kind === id}
              data-testid="materials-kind-{id}"
              onclick={() => (draft.kind = id)}
            >
              {label}
            </TabButton>
          {/each}
        </div>
        {#if draft.swapWarning}
          <StatusMessage tone="info" icon="info" role="status" data-testid="materials-swap-warning">
            {draft.swapWarning}
          </StatusMessage>
        {/if}
        {#if draft.kind === 'text'}
          <TextArea
            size="article"
            aria-label="Текст"
            placeholder="Что в ней написано или как она выглядит"
            data-testid="materials-body-input"
            bind:value={draft.body}
          />
        {:else if draft.picture}
          <div class="materials-handout-picture">
            <MaterialsShot
              url={imageUrl}
              label="Картинка: открыть крупно"
              data-testid="materials-handout-preview"
              onclick={() => (isZoomed = true)}
            />
            <div>
              <input
                class="materials-visually-hidden"
                type="file"
                tabindex="-1"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Заменить картинку"
                data-testid="materials-image-replace-input"
                bind:this={input}
                onchange={(event) => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) void draft.choosePicture(file)
                }}
              />
              <SecondaryButton disabled={draft.preparing || draft.saving} onclick={() => input?.click()}>
                {draft.preparing ? 'Готовим…' : 'Заменить'}
              </SecondaryButton>
            </div>
          </div>
        {:else}
          <ImageDropTile
            shape="row"
            label="Выбрать картинку"
            hint="JPEG, PNG или WebP"
            testId="materials-image-upload"
            disabled={draft.saving}
            busy={draft.preparing}
            onFiles={([file]) => void draft.choosePicture(file)}
            onRejected={(message) => (draft.pictureError = message)}
          />
        {/if}
        {#if draft.pictureError}
          <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-image-error">
            {draft.pictureError}
          </StatusMessage>
        {/if}
      </div>
      {#if draft.kind === 'picture'}
        <label class="materials-field">
          <FieldLabel><span>Подпись</span><span>не обязательно</span></FieldLabel>
          <TextArea
            placeholder="Появится под картинкой"
            data-testid="materials-caption-input"
            bind:value={draft.caption}
          />
        </label>
      {/if}
      <label class="materials-field">
        <FieldLabel>
          <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
        </FieldLabel>
        <TextArea
          placeholder="Где это лежит и что на самом деле значит"
          data-testid="materials-notes-input"
          bind:value={draft.notes}
        />
      </label>
    </div>
  </form>
  <footer class="materials-foot">
    {#if draft.error}
      <StatusMessage tone="error" icon="alert" role="alert" data-testid="materials-form-error">
        {draft.error}
      </StatusMessage>
    {:else if draft.missing}
      <StatusMessage data-testid="materials-form-missing">{draft.missing}</StatusMessage>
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
        form="materials-handout-form"
        size="small"
        data-testid="materials-save"
        disabled={draft.saving || draft.preparing || !!draft.missing}
      >
        <span>{draft.saving ? 'Сохраняем…' : 'Сохранить'}</span>
      </PrimaryButton>
    </div>
  </footer>
</div>

{#if isZoomed && draft.picture}
  <MaterialsImageViewer
    title="Находки"
    images={[{ key: draft.id, url: imageUrl, caption: draft.title.trim() || 'Без названия', note: draft.caption }]}
    current={draft.id}
    onclose={() => (isZoomed = false)}
  />
{/if}

<style>
  .materials-handout-kinds {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .materials-handout-picture {
    display: grid;
    grid-template-columns: 144px minmax(0, 1fr);
    align-items: center;
    gap: 12px;

    > div {
      position: relative;
    }
  }
</style>

<script lang="ts">
  // Unlike a location, a handout has nothing to show before its content: the picture is a part of what is saved
  import { onDestroy, untrack } from 'svelte'
  import type { Handout } from '../../repositories/handouts.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import ImageDropTile from '../../ui/ImageDropTile.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'
  import { HandoutDraft } from './handout-draft.svelte.ts'
  import type { LeaveGuard } from './leave-guard.svelte.ts'
  import MaterialsImageViewer from './MaterialsImageViewer.svelte'
  import MaterialsSaveActions from './MaterialsSaveActions.svelte'
  import MaterialsShot from './MaterialsShot.svelte'

  interface Props {
    // The fields the form starts with
    initial: Handout | undefined
    // The handout as the server has it now; undefined until the first save
    handout: Handout | undefined
    // Everyone has it open large
    isOnTable: boolean
    guard: LeaveGuard
    assets: TableAssetUrls
    // Saved: the list is read again and the handout can be shown. hasLeftover: the old picture stayed in Storage.
    onsaved: (id: string, hasLeftover: boolean) => Promise<void>
    onclose: () => void
  }
  let { initial, handout, isOnTable, guard, assets, onsaved, onclose }: Props = $props()

  const draft = new HandoutDraft(
    untrack(() => initial),
    {
      isSeenByPlayers: () => !!handout && (!!handout.owner || handout.readers.length > 0 || isOnTable),
      onsaved: (id, hasLeftover) => onsaved(id, hasLeftover),
    },
  )
  const { form } = draft
  const isNew = form.isNew
  onDestroy(() => draft.dispose())
  let isZoomed = $state(false)
  let input = $state<HTMLInputElement>()
  const imageUrl = $derived(
    typeof form.draft.picture === 'string' ? assets.url('handout-images', form.draft.picture) : draft.previewUrl,
  )
  const KINDS = [
    { id: 'text', label: 'Текст' },
    { id: 'picture', label: 'Картинка' },
  ] as const

  $effect(() =>
    guard.watch({
      isBusy: () => form.saving || draft.preparing,
      isDirty: () => form.isDirty,
      errors: () => [form.error, draft.pictureError],
      save: form.save,
      discard: draft.discard,
      canSaveOnLeave: () => form.canSaveOnLeave,
      hasRefusedTexts: () => !!form.error,
    }),
  )
</script>

<div
  class="materials-reading"
  role="group"
  aria-labelledby="materials-form-title"
  data-testid="materials-form"
  data-handout-id={form.isNew ? undefined : draft.id}
  {@attach form.attach}
>
  <form class="materials-scroll" onsubmit={(event) => event.preventDefault()}>
    <div class="materials-column is-text">
      <BlockTitle id="materials-form-title">{isNew ? 'Новая находка' : 'Редактирование'}</BlockTitle>
      <label class="materials-field" data-field="title">
        <FieldLabel><span>Название</span><span>обязательно</span></FieldLabel>
        <TextInput
          variant="title"
          placeholder="Например, «Записка из кассы»"
          data-testid="materials-title-input"
          bind:value={form.draft.title}
        />
      </label>
      <div class="materials-field" data-field="body">
        <FieldLabel as="p"><span>Содержимое</span><span>текст или одна картинка</span></FieldLabel>
        <div class="materials-handout-kinds" role="group" aria-label="Содержимое">
          {#each KINDS as { id, label } (id)}
            <TabButton
              selected={form.draft.kind === id}
              aria-pressed={form.draft.kind === id}
              data-testid="materials-kind-{id}"
              onclick={() => (form.draft.kind = id)}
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
        {#if form.draft.kind === 'text'}
          <TextArea
            size="article"
            aria-label="Текст"
            placeholder="Текст находки; можно использовать Markdown"
            data-testid="materials-body-input"
            bind:value={form.draft.body}
          />
        {:else if form.draft.picture}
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
              <SecondaryButton disabled={draft.preparing} onclick={() => input?.click()}>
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
      {#if form.draft.kind === 'picture'}
        <label class="materials-field" data-field="caption">
          <FieldLabel><span>Подпись</span><span>не обязательно</span></FieldLabel>
          <TextArea
            placeholder="Появится под картинкой"
            data-testid="materials-caption-input"
            bind:value={form.draft.caption}
          />
        </label>
      {/if}
      <label class="materials-field" data-field="notes">
        <FieldLabel>
          <span>Заметки мастера</span><span class="materials-private"><Icon name="lock" />видишь только ты</span>
        </FieldLabel>
        <TextArea
          placeholder="Где это лежит и что на самом деле значит"
          data-testid="materials-notes-input"
          bind:value={form.draft.notes}
        />
      </label>
    </div>
  </form>
  <footer class="materials-foot">
    <MaterialsSaveActions {form} name="materials" {onclose} />
  </footer>
</div>

{#if isZoomed && form.draft.picture}
  <MaterialsImageViewer
    title="Находки"
    images={[
      { key: draft.id, url: imageUrl, caption: form.draft.title.trim() || 'Без названия', note: form.draft.caption },
    ]}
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

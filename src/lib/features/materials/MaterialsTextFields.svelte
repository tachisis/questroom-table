<script lang="ts">
  // Title and text: the same two fields in an article and in a section of the rules
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { TextDraft } from './text-draft.svelte.ts'

  interface Props {
    draft: TextDraft
    titlePlaceholder: string
    titleError: string
    bodyPlaceholder: string
  }
  let { draft, titlePlaceholder, titleError, bodyPlaceholder }: Props = $props()
  const form = $derived(draft.form)
  // A new one says what is missing next to its button
  const isTitleErased = $derived(!form.isNew && !form.draft.title.trim())
</script>

<label class="materials-field" data-field="title">
  <FieldLabel><span>Заголовок</span><span>обязательно</span></FieldLabel>
  <TextInput
    variant="title"
    placeholder={titlePlaceholder}
    data-testid="materials-title-input"
    error={isTitleErased}
    bind:value={form.draft.title}
  />
  {#if isTitleErased}<StatusMessage tone="error" role="alert">{titleError}</StatusMessage>{/if}
</label>
<label class="materials-field" data-field="body">
  <FieldLabel><span>Текст</span><span>Markdown: **жирный**, *курсив*, списки, ссылки</span></FieldLabel>
  <TextArea
    size="article"
    placeholder={bodyPlaceholder}
    data-testid="materials-body-input"
    bind:value={form.draft.body}
  />
</label>

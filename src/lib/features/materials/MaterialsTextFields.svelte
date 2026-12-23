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
  let titleField = $state<HTMLElement>()

  $effect(() => {
    if (draft.titleMissing) titleField?.querySelector('input')?.focus()
  })
</script>

<label class="materials-field" bind:this={titleField}>
  <FieldLabel><span>Заголовок</span><span>обязательно</span></FieldLabel>
  <TextInput
    variant="title"
    placeholder={titlePlaceholder}
    data-testid="materials-title-input"
    error={draft.titleMissing}
    aria-invalid={draft.titleMissing}
    bind:value={draft.title}
    oninput={() => (draft.titleMissing = false)}
  />
  {#if draft.titleMissing}<StatusMessage tone="error" role="alert">{titleError}</StatusMessage>{/if}
</label>
<label class="materials-field">
  <FieldLabel>Текст</FieldLabel>
  <TextArea size="article" placeholder={bodyPlaceholder} data-testid="materials-body-input" bind:value={draft.body} />
</label>

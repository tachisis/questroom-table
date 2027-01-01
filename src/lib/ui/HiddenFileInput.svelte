<!--
@component
File input nobody sees: a button of the parent opens it with `open()`. It hands over the chosen files and forgets them, so the same file can be chosen again.

**Use for:** «Заменить» or «Добавить» made of an ordinary button.

**Not for:** a drop target (ImageDropTile) or a picture with a preview (ImageUpload).
-->

<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'

  type Props = {
    /** The accessible name of the input */
    label: string
    accept?: string
    onfiles: (files: File[]) => void
  } & Omit<HTMLInputAttributes, 'type' | 'class' | 'accept' | 'aria-label' | 'onchange'>

  let { label, accept = 'image/jpeg,image/png,image/webp', onfiles, ...rest }: Props = $props()

  let input = $state<HTMLInputElement>()

  export function open() {
    input?.click()
  }
</script>

<input
  bind:this={input}
  class="visually-hidden"
  type="file"
  tabindex="-1"
  {accept}
  aria-label={label}
  onchange={(event) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (files.length) onfiles(files)
  }}
  {...rest}
/>

<script lang="ts">
  // A small action that needs a second press on the same button: the first one asks, and the question goes away in 4 s.
  import { onDestroy } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import SecondaryButton from './SecondaryButton.svelte'

  type Props = {
    // The question shown after the first press
    question?: string
    tone?: 'default' | 'danger'
    // What the action is about, for a screen reader: «из книжки: Имя NPC»
    about?: string
    label: string
    onconfirm: () => void
  } & Omit<HTMLButtonAttributes, 'class' | 'onclick' | 'aria-label'>

  let { question = 'Точно удалить?', tone = 'danger', about, label, onconfirm, ...rest }: Props = $props()

  const CONFIRM_MS = 4000

  let confirming = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  const text = $derived(confirming ? question : label)

  onDestroy(() => clearTimeout(timer))

  function press() {
    clearTimeout(timer)
    confirming = !confirming
    if (confirming) timer = setTimeout(() => (confirming = false), CONFIRM_MS)
    else onconfirm()
  }
</script>

<SecondaryButton
  {...rest}
  href={undefined}
  tone={confirming ? 'confirm' : tone}
  aria-label={about ? `${text} ${about}` : undefined}
  data-confirm={confirming}
  onclick={press}
>
  {text}
</SecondaryButton>

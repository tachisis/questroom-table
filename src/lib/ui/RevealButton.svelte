<!--
@component
Opens something to players or hides it, in words. Opening takes a second press, hiding does not.

**Use for:** a touch screen, where an eye has no tooltip and one stray tap would show a secret.

**Not for:** the full-size site, where it is an IconButton with `lit`.
-->

<script lang="ts">
  import ConfirmButton from './ConfirmButton.svelte'
  import Icon from './Icon.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  interface Props {
    isOpen: boolean
    /** What it is about, for a screen reader: «карта: Первый этаж» */
    about?: string
    busy?: boolean
    testId: string
    onpress: () => void
  }

  let { isOpen, about, busy = false, testId, onpress }: Props = $props()
</script>

{#if isOpen}
  <SecondaryButton
    disabled={busy}
    aria-label={about ? `Скрыть от игроков ${about}` : undefined}
    data-testid={testId}
    data-lit="true"
    onclick={onpress}
  >
    <Icon name="eye-off" />Скрыть
  </SecondaryButton>
{:else}
  <ConfirmButton
    ignoreDoubleTap
    tone="default"
    label="Открыть игрокам"
    question="Точно открыть?"
    {about}
    disabled={busy}
    data-testid={testId}
    data-lit="false"
    onconfirm={onpress}
  />
{/if}

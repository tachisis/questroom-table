<!--
@component
«Нет связи» over a section that stays open: what works, what does not and when it will. The parent gives it a place.

**Use for:** the connection is lost and the loaded data stays on screen.

**Not for:** any other error or notice (NoticeBox); the place of a «Повторить» button (ConnectionWait).
-->

<script lang="ts">
  import Icon from './Icon.svelte'

  interface Props {
    text: string
    /** The whole text in several lines, for a touch screen: it has no hover to show what is cut */
    wrap?: boolean
  }

  let { text, wrap = false }: Props = $props()

  let line = $state<HTMLElement>()
  let isCut = $state(false)

  function checkCut() {
    isCut = !!line && line.scrollWidth > line.clientWidth
  }
</script>

<p
  class="connection-strip"
  class:is-wrapped={wrap}
  role="status"
  title={isCut ? `Нет связи, не обновляй страницу. ${text}` : undefined}
  onpointerenter={checkCut}
  data-testid="connection-strip"
>
  <Icon name="alert" /><span bind:this={line}><strong>Нет связи, не обновляй страницу.</strong> {text}</span>
</p>

<style>
  .connection-strip {
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin: 0;
    padding: 0 16px;
    background: var(--surface-selected), var(--bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 40%, transparent);
    color: var(--text-master);
    font: 400 12px/22px var(--font-text);

    span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    strong {
      color: var(--text-strong);
      font-weight: 500;
    }

    :global(.icon) {
      width: 16px;
      height: 16px;
      flex: none;
      color: var(--red-text);
    }
  }

  .connection-strip.is-wrapped {
    height: auto;
    min-height: 36px;
    padding: 6px 16px;
    font-size: 13px;
    line-height: 1.45;

    span {
      white-space: normal;
    }
  }
</style>

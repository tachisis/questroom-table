<script lang="ts">
  // The 3D d20 over the centre of the table. It drops on mount, reports the face it landed on,
  // stays on the table for a moment and then asks to be removed.
  // With knownValue it is somebody else's roll: the die falls on that number, and nothing falls when it cannot.
  import { onMount } from 'svelte'
  import { fairD20, prefersReducedMotion, ROLL_MARK_LABELS, rollMark } from './dice.ts'

  interface Props {
    rollerName: string
    label?: string
    hidden?: boolean
    knownValue?: number
    onsettle: (value: number) => Promise<unknown> | void
    ondone: () => void
  }

  let { rollerName, label, hidden = false, knownValue, onsettle, ondone }: Props = $props()

  // How long the settled die stays visible, as in the mockup
  const SHOW_RESULT_MS = 2600
  const SHOW_KNOWN_RESULT_MS = 1600

  let host: HTMLDivElement
  let value = $state<number | null>(null)
  const note = $derived.by(() => {
    if (value === null) return 'Куб падает на стол…'
    const mark = rollMark(value)
    return `Выпало ${value}${mark ? ` · ${ROLL_MARK_LABELS[mark]}` : ''}`
  })

  onMount(() => {
    let removed = false
    let hideTimer = 0
    let die: import('./d20-die.ts').D20Die | null = null

    async function rollDie() {
      let shown = false
      let result: number
      try {
        if (prefersReducedMotion()) throw new Error('Reduced motion: no animation')
        const { D20Die } = await import('./d20-die.ts')
        if (removed) return
        die = new D20Die(host)
        if (knownValue === undefined) result = await die.roll()
        else {
          await die.replay(knownValue)
          result = knownValue
        }
        shown = true
      } catch (error) {
        if (removed) return
        if (die) console.warn(error)
        die?.dispose()
        die = null
        result = knownValue ?? fairD20()
      }
      if (removed) return
      value = result
      await onsettle(result)
      if (removed) return
      if (shown) hideTimer = window.setTimeout(ondone, knownValue === undefined ? SHOW_RESULT_MS : SHOW_KNOWN_RESULT_MS)
      else ondone()
    }

    void rollDie()
    return () => {
      removed = true
      clearTimeout(hideTimer)
      die?.dispose()
    }
  })
</script>

<div
  class="table-die"
  bind:this={host}
  data-testid="die-layer"
  data-die-value={value ?? undefined}
  data-own={knownValue === undefined}
>
  <div class="table-die-tag">
    <b aria-hidden="true"></b><em>
      {#if hidden}Скрытый бросок · <span>видишь только ты</span>{:else}Бросок d20 · <span>{rollerName}</span>{/if}
      {#if label}· {label}{/if}
    </em>
  </div>
  <p class="table-die-note" aria-live="polite">
    {note}
  </p>
</div>

<style>
  .table-die {
    position: absolute;
    z-index: 3;
    inset: 0;
    pointer-events: none;

    :global(canvas) {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
    }
  }

  .table-die-tag {
    position: absolute;
    z-index: 1;
    top: 12px;
    left: 50%;
    max-width: calc(100% - 24px);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 40%, transparent);
    color: var(--text-2);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
    transform: translateX(-50%);

    b {
      width: 6px;
      height: 6px;
      flex: none;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }

    em {
      overflow: hidden;
      font-style: normal;
      text-overflow: ellipsis;
    }

    span {
      color: var(--cyan-text);
    }
  }

  .table-die-note {
    position: absolute;
    z-index: 1;
    bottom: 16px;
    left: 50%;
    margin: 0;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    color: var(--text-2);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
    transform: translateX(-50%);
  }
</style>

<!--
@component
72 px tile of a location map: its picture under the number and the name. With `onclick` it is a radio button, without it a still picture of the choice. `concealed` greys the picture of a map that players do not see.

**Use for:** choosing the map of a scene, in a group with `role="radiogroup"`.

**Not for:** choosing a location (SceneEditorLocationPicker); a picture that opens large (MaterialsShot).
-->

<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'

  type Props = {
    label: string
    number?: string
    url?: string | null
    selected?: boolean
    concealed?: boolean
    onclick?: () => void
  } & Omit<HTMLAttributes<HTMLElement>, 'class' | 'onclick'>

  let { label, number, url, selected = false, concealed = false, onclick, ...rest }: Props = $props()
</script>

<svelte:element
  this={onclick ? 'button' : 'div'}
  type={onclick ? 'button' : undefined}
  role={onclick ? 'radio' : undefined}
  aria-checked={onclick ? selected : undefined}
  class="map-tile"
  class:is-selected={selected}
  class:is-concealed={concealed}
  title={label}
  {onclick}
  {...rest}
>
  {#if url}<img src={url} alt="" />{/if}
  {#if number}<i>{number}</i>{/if}
  <span>{label}</span>
</svelte:element>

<style>
  .map-tile {
    position: relative;
    width: 100%;
    height: 72px;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
    padding: 8px;
    border: 0;
    border-radius: 0;
    background:
      linear-gradient(color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      linear-gradient(90deg, color-mix(in srgb, var(--cyan) 8%, transparent) 1px, transparent 1px) 0 0 / 12px 12px,
      var(--bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);
    color: var(--text-2);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-align: left;
    text-transform: uppercase;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.55;
    }

    span {
      position: relative;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    i {
      position: absolute;
      top: 8px;
      left: 8px;
      color: var(--text-muted);
      font-style: normal;
    }
  }

  button.map-tile {
    cursor: pointer;
  }

  .map-tile:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .map-tile.is-selected {
    box-shadow:
      inset 0 0 0 2px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);

    i {
      color: var(--red-text);
    }
  }

  .map-tile.is-concealed {
    img {
      opacity: 0.25;
      filter: grayscale(1);
    }
  }

  @media (hover: hover) {
    button.map-tile:hover:not(.is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
      color: var(--text-strong);
    }
  }
</style>

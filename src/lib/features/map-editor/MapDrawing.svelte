<script lang="ts" module>
  // Every colour of the picture. A file has no page around it, so drawing-image.ts puts their values into it.
  export const MAP_COLORS = [
    '--map-ground',
    '--map-floor',
    '--map-floor-dark',
    '--map-wall',
    '--map-door',
    '--map-road',
    '--map-water',
    '--map-green',
    '--map-paved',
    '--map-object',
    '--map-object-line',
    '--map-stairs',
    '--map-tree',
    '--map-tree-line',
    '--map-label',
    '--map-label-outline',
    // Not seen: the mask of doors
    '--text-strong',
    '--bg',
  ]

  const TYPE_NAMES = {
    room: 'Помещение',
    wall: 'Стена',
    door: 'Дверь',
    road: 'Дорога',
    area: 'Область',
    object: 'Предмет',
  }

  export const nameOf = (element: MapElement) =>
    element.type === 'label' ? `Подпись «${element.text}»` : TYPE_NAMES[element.type]
</script>

<script lang="ts">
  // The drawn map as one SVG: on the screen of the editor, on its tools and in the saved picture.
  // Styles are inline and not in <style>: they have to go into the file together with the shapes.
  import type { Snippet } from 'svelte'
  import {
    DOOR_LENGTH,
    LABEL_SIZES,
    LAYERS,
    MAP_HEIGHT,
    MAP_WIDTH,
    pathOf,
    ROAD_WIDTHS,
    roomOfDoor,
    WALL_WIDTH,
    type MapElement,
  } from './drawing.ts'

  interface Props {
    elements: MapElement[]
    // left, top, width, height
    viewBox?: [number, number, number, number]
    // The picture gets its texts from the canvas: a file does not know the fonts of the page
    withLabels?: boolean
    // Elements can be pressed and reached with Tab
    interactive?: boolean
    selectedId?: string | null
    onfocuselement?: (id: string) => void
    children?: Snippet
  }
  let {
    elements,
    viewBox = [0, 0, MAP_WIDTH, MAP_HEIGHT],
    withLabels = true,
    interactive = false,
    selectedId = null,
    onfocuselement,
    children,
  }: Props = $props()
  const uid = $props.id()

  // Thin lines are easier to hit with a wider invisible one
  const HIT_WIDTH = 30
  const STAIR_LINES = [1, 2, 3, 4, 5]
  const doors = $derived(elements.filter((element) => element.type === 'door'))
  const layers = $derived(LAYERS.map((type) => ({ type, items: elements.filter((element) => element.type === type) })))
</script>

{#snippet shape(element: MapElement)}
  {#if element.type === 'area'}
    <path d={pathOf(element)} style:fill="var(--map-{element.surface})"></path>
  {:else if element.type === 'road'}
    <path
      d={pathOf(element)}
      style="fill: none; stroke: var(--map-road); stroke-linecap: round; stroke-linejoin: round"
      style:stroke-width={ROAD_WIDTHS[element.size]}
    ></path>
  {:else if element.type === 'room'}
    <rect
      x={element.x - element.width / 2}
      y={element.y - element.height / 2}
      width={element.width}
      height={element.height}
      style="stroke: var(--map-wall)"
      style:fill={element.floor === 'dark' ? 'var(--map-floor-dark)' : 'var(--map-floor)'}
      style:stroke-width={WALL_WIDTH}
    ></rect>
  {:else if element.type === 'wall'}
    {#if interactive}
      <path d={pathOf(element)} style="fill: none; stroke: transparent" style:stroke-width={HIT_WIDTH}></path>
    {/if}
    <path
      d={pathOf(element)}
      mask="url(#{uid}-doors)"
      style="fill: none; stroke: var(--map-wall); stroke-linecap: square"
      style:stroke-width={WALL_WIDTH}
    ></path>
  {:else if element.type === 'door'}
    {@const room = roomOfDoor(element, elements)}
    <g transform="translate({element.x} {element.y}) rotate({element.angle})">
      {#if interactive}
        <rect x={-DOOR_LENGTH / 2} y={-HIT_WIDTH / 2} width={DOOR_LENGTH} height={HIT_WIDTH} style="fill: transparent"
        ></rect>
      {/if}
      {#if room}
        <!-- The gap in the wall of a room; a plain wall has a mask for it -->
        <rect
          x={-DOOR_LENGTH / 2}
          y={-WALL_WIDTH / 2 - 1}
          width={DOOR_LENGTH}
          height={WALL_WIDTH + 2}
          style:fill={room.floor === 'dark' ? 'var(--map-floor-dark)' : 'var(--map-floor)'}
        ></rect>
      {/if}
      {#if !element.open}
        <rect x={-DOOR_LENGTH / 2} y="-7" width={DOOR_LENGTH} height="14" rx="2" style="fill: var(--map-door)"></rect>
      {/if}
    </g>
  {:else if element.type === 'object'}
    {@const { width, height } = element}
    <g transform="translate({element.x} {element.y}) rotate({element.angle})" style="stroke-width: 3">
      {#if element.shape === 'tree'}
        <circle r={width / 2} style="fill: var(--map-tree); stroke: var(--map-tree-line)"></circle>
        <circle r={width / 7} style="fill: var(--map-tree-line)"></circle>
      {:else if element.shape === 'round'}
        <circle r={width / 2} style="fill: var(--map-object); stroke: var(--map-object-line)"></circle>
      {:else}
        <rect
          x={-width / 2}
          y={-height / 2}
          {width}
          {height}
          rx={element.shape === 'box' ? 3 : 0}
          style="stroke: var(--map-object-line)"
          style:fill={element.shape === 'box' ? 'var(--map-object)' : 'var(--map-stairs)'}
        ></rect>
        {#if element.shape === 'stairs'}
          <path
            d={STAIR_LINES.map((line) => `M${-width / 2} ${-height / 2 + (height * line) / 6}h${width}`).join('')}
            style="stroke: var(--map-object-line)"
          ></path>
        {/if}
      {/if}
    </g>
  {:else if withLabels}
    <!-- The same place and look as in drawing-image.ts -->
    <text
      x={element.x}
      y={element.y + LABEL_SIZES[element.size] * 0.35}
      text-anchor="middle"
      style="fill: var(--map-label); stroke: var(--map-label-outline); stroke-width: 6; stroke-linejoin: round; paint-order: stroke; font-family: var(--font-text); font-weight: 500"
      style:font-size="{LABEL_SIZES[element.size]}px"
    >
      {element.text}
    </text>
  {/if}
{/snippet}

<svg viewBox={viewBox.join(' ')} aria-hidden={interactive ? undefined : 'true'} style="display: block">
  <mask id="{uid}-doors" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
    <rect width={MAP_WIDTH} height={MAP_HEIGHT} style="fill: var(--text-strong)"></rect>
    {#each doors as door (door.id)}
      <rect
        x={-DOOR_LENGTH / 2}
        y={-WALL_WIDTH}
        width={DOOR_LENGTH}
        height={WALL_WIDTH * 2}
        transform="translate({door.x} {door.y}) rotate({door.angle})"
        style="fill: var(--bg)"
      ></rect>
    {/each}
  </mask>
  <rect x={viewBox[0]} y={viewBox[1]} width={viewBox[2]} height={viewBox[3]} style="fill: var(--map-ground)"></rect>
  {#each layers as { type, items } (type)}
    {#each items as element (element.id)}
      {#if interactive}
        <g
          role="button"
          tabindex="0"
          aria-label={nameOf(element)}
          aria-pressed={element.id === selectedId}
          data-testid="map-editor-element"
          data-element-id={element.id}
          data-element-type={element.type}
          style="outline: none"
          onfocus={() => onfocuselement?.(element.id)}
        >
          {@render shape(element)}
        </g>
      {:else}
        {@render shape(element)}
      {/if}
    {/each}
  {/each}
  {@render children?.()}
</svg>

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
    '--map-trunk',
    '--map-label',
    '--map-label-outline',
    // Not seen: the mask of doors
    '--text-strong',
    '--bg',
  ]
</script>

<script lang="ts">
  // The drawn map as one SVG: on the screen of the editor, on its tools and in the saved picture.
  // Styles are inline and not in <style>: they have to go into the file together with the shapes.
  import type { Snippet } from 'svelte'
  import {
    canHaveCaption,
    CAPTION_SIZE,
    LABEL_SIZES,
    LAYERS,
    linesOf,
    MAP_HEIGHT,
    MAP_WIDTH,
    pathOf,
    ROAD_WIDTHS,
    roomOfDoor,
    TEXT_OUTLINE,
    WALL_WIDTH,
    type MapElement,
    type Point,
  } from './drawing.ts'
  import { nameOf } from './tools.ts'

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
  // The crown of a tree 100 × 100: middle and radius of its puffs
  const PUFFS = [
    [0, -25, 23],
    [-24, -6, 21],
    [24, -6, 21],
    [-10, 9, 17],
    [11, 9, 17],
  ]
  const doors = $derived(elements.filter((element) => element.type === 'door'))
  const layers = $derived(LAYERS.map((type) => ({ type, items: elements.filter((element) => element.type === type) })))
</script>

<!-- The same places and look as in drawing-image.ts -->
{#snippet text(value: string, middle: Point, size: number)}
  <text
    text-anchor="middle"
    style="fill: var(--map-label); stroke: var(--map-label-outline); stroke-linejoin: round; paint-order: stroke; font-family: var(--font-text); font-weight: 500"
    style:font-size="{size}px"
    style:stroke-width={size * TEXT_OUTLINE}
  >
    {#each linesOf(value, middle, size) as { line, x, y }, index (index)}<tspan {x} {y}>{line}</tspan>{/each}
  </text>
{/snippet}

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
        <rect
          x={-element.width / 2}
          y={-HIT_WIDTH / 2}
          width={element.width}
          height={HIT_WIDTH}
          style="fill: transparent"
        ></rect>
      {/if}
      {#if room}
        <!-- The gap in the wall of a room; a plain wall has a mask for it -->
        <rect
          x={-element.width / 2}
          y={-WALL_WIDTH / 2 - 1}
          width={element.width}
          height={WALL_WIDTH + 2}
          style:fill={room.floor === 'dark' ? 'var(--map-floor-dark)' : 'var(--map-floor)'}
        ></rect>
      {/if}
      {#if !element.open}
        <rect x={-element.width / 2} y="-7" width={element.width} height="14" rx="2" style="fill: var(--map-door)"
        ></rect>
      {/if}
    </g>
  {:else if element.type === 'object'}
    {@const { width, height } = element}
    <g transform="translate({element.x} {element.y}) rotate({element.angle})" style="stroke-width: 3">
      {#if element.shape === 'tree'}
        {#if interactive}
          <circle r={width / 2} style="fill: transparent"></circle>
        {/if}
        <g transform="scale({width / 100})">
          <path d="M-9 49Q-4 40 -4 14H4Q4 40 9 49Z" style="fill: var(--map-trunk)"></path>
          <!-- The puffs over their own outlines: one line goes around them all -->
          {#each PUFFS as [x, y, r], index (index)}
            <circle cx={x} cy={y} {r} style="fill: none; stroke: var(--map-tree-line); stroke-width: 6"></circle>
          {/each}
          {#each PUFFS as [x, y, r], index (index)}
            <circle cx={x} cy={y} {r} style="fill: var(--map-tree)"></circle>
          {/each}
          <path
            d="M-12 -32Q-4 -40 6 -36M-34 -8Q-30 -18 -19 -18M14 -12Q24 -18 33 -10M-6 6Q4 0 13 6"
            style="fill: none; stroke: var(--map-tree-line); stroke-width: 4; stroke-linecap: round"
          ></path>
        </g>
      {:else if element.shape === 'round'}
        <circle r={width / 2} style="fill: var(--map-object); stroke: var(--map-object-line)"></circle>
      {:else}
        <rect
          x={-width / 2}
          y={-height / 2}
          {width}
          {height}
          rx={element.shape === 'stairs' ? 0 : element.shape === 'box' ? 3 : 10}
          style="stroke: var(--map-object-line)"
          style:fill={element.shape === 'stairs' ? 'var(--map-stairs)' : 'var(--map-object)'}
        ></rect>
        {#if element.shape === 'sofa' || element.shape === 'armchair'}
          <!-- The back and the arms -->
          <path
            d="M{-width / 2 + 12} {height / 2}V{-height / 2 + 16}H{width / 2 - 12}V{height / 2}"
            style="fill: none; stroke: var(--map-object-line)"
          ></path>
        {:else if element.shape === 'bed'}
          <!-- The pillow and the blanket -->
          <rect
            x={-width / 2 + 10}
            y={-height / 2 + 8}
            width={Math.max(0, width - 20)}
            height={height * 0.18}
            rx="6"
            style="fill: none; stroke: var(--map-object-line)"
          ></rect>
          <path d="M{-width / 2} {-height / 2 + height * 0.18 + 16}h{width}" style="stroke: var(--map-object-line)"
          ></path>
        {:else if element.shape === 'stairs'}
          <path
            d={STAIR_LINES.map((line) => `M${-width / 2} ${-height / 2 + (height * line) / 6}h${width}`).join('')}
            style="stroke: var(--map-object-line)"
          ></path>
        {/if}
      {/if}
    </g>
  {:else if withLabels}
    {@render text(element.text, element, LABEL_SIZES[element.size])}
  {/if}
{/snippet}

<svg viewBox={viewBox.join(' ')} aria-hidden={interactive ? undefined : 'true'} style="display: block">
  <mask id="{uid}-doors" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
    <rect width={MAP_WIDTH} height={MAP_HEIGHT} style="fill: var(--text-strong)"></rect>
    {#each doors as door (door.id)}
      <rect
        x={-door.width / 2}
        y={-WALL_WIDTH}
        width={door.width}
        height={WALL_WIDTH * 2}
        transform="translate({door.x} {door.y}) rotate({door.angle})"
        style="fill: var(--bg)"
      ></rect>
    {/each}
  </mask>
  <rect x={viewBox[0]} y={viewBox[1]} width={viewBox[2]} height={viewBox[3]} style="fill: var(--map-ground)"></rect>
  {#each layers as { type, items } (type)}
    {#if type === 'label' && withLabels}
      <!-- Over all objects, as in the picture -->
      <g style="pointer-events: none">
        {#each elements.filter(canHaveCaption) as object (object.id)}
          {@render text(object.text, object, CAPTION_SIZE)}
        {/each}
      </g>
    {/if}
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

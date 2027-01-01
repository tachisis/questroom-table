<script lang="ts">
  // The window where the master draws a map of a location (docs/map-editor.md). Mounted while it is open.
  import { onDestroy, onMount, tick, untrack } from 'svelte'
  import { getMapDrawing, nextMapLabel, saveDrawnMap, type LocationMap } from '../../repositories/locations.ts'
  import { addBeforeLeaveGuard } from '../../router/router.svelte.ts'
  import { supabase } from '../../supabase/client.ts'
  import type { Json } from '../../supabase/database.types.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import { auth } from '../../stores/auth.svelte.ts'
  import ConnectionWait from '../../ui/ConnectionWait.svelte'
  import CornerLoader from '../../ui/CornerLoader.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { describeError } from '../materials/describe-error.ts'
  import { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import LeaveDialog from '../../ui/LeaveDialog.svelte'
  import { MAX_ZOOM, MIN_ZOOM, MapView } from '../table/map-view.svelte.ts'
  import {
    bringToFront,
    CELL,
    cornersOf,
    createElement,
    dropRepeatedPoint,
    hasBox,
    hasPoints,
    insertPoint,
    isRound,
    MAP_HEIGHT,
    MAP_WIDTH,
    MAX_ELEMENTS,
    middlesOf,
    moveElement,
    movePoint,
    pathOf,
    placeInWall,
    removeElement,
    replaceElement,
    resizeBox,
    resizeDoor,
    stepOf,
    textBoxOf,
    type ElementKind,
    type DoorElement,
    type MapElement,
    type Point,
  } from './drawing.ts'
  import { drawMapImage } from './drawing-image.ts'
  import { EditorState } from './editor-state.svelte.ts'
  import MapDrawing from './MapDrawing.svelte'
  import MapElementPanel from './MapElementPanel.svelte'
  import { LABEL_TOOL, nameOf, TOOL_GROUPS, toolOf, type Tool } from './tools.ts'

  interface Props {
    locationId: string
    locationTitle: string
    // The drawn map to change; null for a new one
    map: LocationMap | null
    // All maps of the location: a new one gets the next «Карта N»
    maps: LocationMap[]
    onsaved: (map: LocationMap) => void
    onclose: () => void
  }
  let { locationId, locationTitle, map, maps, onsaved, onclose }: Props = $props()

  const ZOOM_STEP = 1.4
  const PAN_STEP_PX = 60
  // A shaking hand is not a drag
  const DRAG_THRESHOLD_PX = 5
  const HANDLE_PX = 12
  const MIDDLE_PX = 8
  // What a finger can hit
  const HANDLE_HIT_PX = 28
  // Between the end of a door and its square: the door itself stays free to be moved
  const DOOR_HANDLE_GAP_PX = 10
  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }

  // The map as it was when the window opened: a reread of the list under it must not swap it
  const opened = untrack(() => map)
  const mapId = opened?.id ?? crypto.randomUUID()
  const firstLabel = untrack(() => opened?.label ?? nextMapLabel(maps))
  const editor = new EditorState()
  const view = new MapView()
  view.open(mapId)
  view.setImage(MAP_WIDTH, MAP_HEIGHT)
  const guard = new LeaveGuard()
  const uncertainPaths: string[] = []
  // The picture that the next save replaces
  let storedPath = opened?.storage_path ?? null

  let dialog = $state<HTMLDialogElement>()
  let stage = $state<HTMLElement>()
  let panel = $state<MapElementPanel>()
  let width = $state(0)
  let height = $state(0)
  let label = $state(firstLabel)
  let savedLabel = $state(firstLabel)
  let status = $state<'loading' | 'failed' | 'ready'>(opened ? 'loading' : 'ready')
  let tool = $state<ElementKind | null>(null)
  let openGroup = $state<string | null>(TOOL_GROUPS[0].id)
  let notice = $state('')
  let saving = $state(false)
  // A field gives its value on blur: until then the map does not know that it has changed
  let isTyping = $state(false)
  let error = $state('')
  const opener = document.activeElement

  const isDirty = $derived(editor.isDirty || label.trim() !== savedLabel)

  $effect.pre(() => view.setBox(width, height))
  $effect(() => guard.resume())
  $effect(() =>
    guard.watch({
      isBusy: () => saving,
      isDirty: () => isDirty,
      errors: () => [error],
      save,
      discard: () => {
        editor.discard()
        label = savedLabel
      },
    }),
  )

  onMount(() => {
    dialog?.showModal()
    if (opened) void load()
    // A new map has nothing to save until something is drawn
    else editor.open([])
    const removeGuard = addBeforeLeaveGuard((proceed) => {
      settleField()
      return guard.allows(proceed)
    })
    const askBeforeUnload = (event: BeforeUnloadEvent) => {
      if (guard.isUnsaved) event.preventDefault()
    }
    window.addEventListener('beforeunload', askBeforeUnload)
    return () => {
      removeGuard()
      window.removeEventListener('beforeunload', askBeforeUnload)
    }
  })

  onDestroy(() => {
    // After the window leaves the page
    setTimeout(() => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    })
  })

  // The connection is back
  $effect(() => {
    if (auth.reconnections)
      untrack(() => {
        if (status === 'failed') void load()
      })
  })

  async function load() {
    status = 'loading'
    try {
      editor.open((await getMapDrawing(supabase, mapId)) as unknown as MapElement[])
      status = 'ready'
    } catch (cause) {
      console.error(cause)
      status = 'failed'
    }
  }

  async function save(): Promise<boolean> {
    if (saving || status !== 'ready') return false
    error = ''
    const name = label.trim()
    if (!name) error = 'Без названия карту не сохранить.'
    else if (!editor.elements.length) error = 'Карта пустая. Нарисуй хотя бы один элемент.'
    if (error) return false
    saving = true
    tool = null
    editor.endDrag(true)
    gesture = null
    const elements = editor.elements
    try {
      const file = await drawMapImage(elements)
      const saved = await saveDrawnMap(
        supabase,
        {
          mapId,
          locationId,
          label: name,
          elements: elements as unknown as Json,
          previousPath: storedPath,
        },
        file,
        uncertainPaths,
      )
      storedPath = saved.storage_path
      editor.markSaved(elements)
      label = savedLabel = name
      onsaved(saved)
      return true
    } catch (cause) {
      error = describeError(cause)
      return false
    } finally {
      saving = false
    }
  }

  const close = () => guard.leave(onclose)

  const isTextField = (target: unknown) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement

  // A field gives its value to the chosen element on blur, which must come before the choice changes
  function settleField() {
    const field = document.activeElement
    if (isTextField(field) && dialog?.contains(field)) field.blur()
  }

  // ---------- drawing with the pointer ----------

  type Gesture = { pointerId: number; startX: number; startY: number; moved: boolean } & (
    | { kind: 'pan'; lastX: number; lastY: number; deselect: boolean }
    // `update` gets the pointer on the map and returns the drawing as it is then
    | { kind: 'edit'; from: Point; update: (pointer: Point) => MapElement[]; finish?: () => void }
    | { kind: 'draw'; tool: Exclude<ElementKind, 'door'>; from: Point; id: string; base: MapElement[] }
  )
  let gesture = $state.raw<Gesture | null>(null)
  const isPanning = $derived(gesture?.kind === 'pan' && gesture.moved)

  function toMap(event: { clientX: number; clientY: number }): Point {
    const box = stage?.getBoundingClientRect()
    const point = view.toMap(event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0))
    return { x: point.x * MAP_WIDTH, y: point.y * MAP_HEIGHT }
  }

  function chooseTool(next: ElementKind | null) {
    tool = next
    notice = ''
    if (tool) editor.selectedId = null
    stage?.focus({ preventScroll: true })
  }

  function refuseWhenFull() {
    if (editor.isFull) notice = `На карте уже ${MAX_ELEMENTS} элементов, больше добавить нельзя.`
    return editor.isFull
  }

  function addDoor(point: Point) {
    const place = placeInWall(point, editor.elements)
    if (!place) {
      notice = 'Дверь ставится на стену. Нажми на стену или край помещения.'
      return
    }
    const id = crypto.randomUUID()
    editor.change([...editor.elements, { id, type: 'door', ...place, open: false }])
    editor.selectedId = id
  }

  function finishNew(id: string, kind: ElementKind) {
    editor.selectedId = id
    if (kind !== 'label') return
    // The next thing to do is to type its text
    tool = null
    void tick().then(() => panel?.editLabel())
  }

  function press(event: PointerEvent) {
    if (gesture || saving || !stage || (event.button !== 0 && event.button !== 1)) return
    settleField()
    const target = event.target as Element
    const start = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }
    const from = toMap(event)
    notice = ''
    const handle = target.closest<SVGElement>('[data-handle]')
    const pressedId = target.closest<SVGElement>('[data-element-id]')?.dataset.elementId
    if (event.button === 1) {
      event.preventDefault()
      gesture = { ...start, kind: 'pan', lastX: event.clientX, lastY: event.clientY, deselect: false }
    } else if (handle && editor.selected) {
      const drag = pullHandle(editor.selected, handle.dataset, from)
      gesture = { ...start, kind: 'edit', from, ...drag }
    } else if (tool) {
      if (refuseWhenFull()) return
      if (tool === 'door') {
        addDoor(from)
        return
      }
      gesture = { ...start, kind: 'draw', tool, from, id: crypto.randomUUID(), base: editor.elements }
    } else if (pressedId) {
      editor.selectedId = pressedId
      gesture = { ...start, kind: 'edit', from, update: moveFrom(pressedId, from) }
    } else gesture = { ...start, kind: 'pan', lastX: event.clientX, lastY: event.clientY, deselect: true }
    stage.setPointerCapture(event.pointerId)
    if (gesture.kind !== 'pan') editor.startDrag()
  }

  function moveFrom(id: string, from: Point) {
    const base = editor.elements
    const element = base.find((item) => item.id === id)!
    return (pointer: Point) => {
      const dx = pointer.x - from.x
      const dy = pointer.y - from.y
      if (element.type !== 'door') return replaceElement(base, moveElement(element, dx, dy))
      const place = placeInWall({ x: element.x + dx, y: element.y + dy }, base, element.width)
      return place ? replaceElement(base, { ...element, ...place }) : editor.elements
    }
  }

  function pullHandle(element: MapElement, { handle, x, y, index }: DOMStringMap, from: Point) {
    const base = editor.elements
    if (element.type === 'door') {
      const side = Number(x)
      // The square stands a little beyond the end of the door
      const [end] = doorEnds(element, 0).filter((item) => item.side === side)
      return {
        update: (pointer: Point) => {
          const pulled = { x: end.x + pointer.x - from.x, y: end.y + pointer.y - from.y }
          return replaceElement(base, resizeDoor(element, side, pulled, base))
        },
      }
    }
    if (hasBox(element)) {
      const side = { x: Number(x), y: Number(y) }
      return { update: (pointer: Point) => replaceElement(base, resizeBox(element, side, pointer)) }
    }
    if (!hasPoints(element)) return { update: () => base }
    const place = Number(index)
    // Doors are looked up in the walls as they are with the new point
    const withPoint = handle === 'middle' ? insertPoint(element, place, middlesOf(element)[place - 1]) : element
    const start = replaceElement(base, withPoint)
    return {
      update: (pointer: Point) => replaceElement(start, movePoint(withPoint, place, pointer)),
      finish: () => {
        const changed = editor.elements.find((item) => item.id === element.id)
        if (changed && hasPoints(changed)) {
          const shorter = dropRepeatedPoint(changed, place)
          if (shorter !== changed) editor.drag(replaceElement(editor.elements, shorter))
        }
      },
    }
  }

  function move(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.pointerId) return
    if (!gesture.moved) {
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < DRAG_THRESHOLD_PX) return
      gesture = { ...gesture, moved: true }
    }
    if (gesture.kind === 'pan') {
      view.panBy(event.clientX - gesture.lastX, event.clientY - gesture.lastY)
      gesture = { ...gesture, lastX: event.clientX, lastY: event.clientY }
    } else if (gesture.kind === 'edit') editor.drag(gesture.update(toMap(event)))
    else {
      const { base, tool: kind, from, id } = gesture
      editor.drag([...base, createElement(kind, from, toMap(event), id)])
    }
  }

  function release(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const ended = gesture
    gesture = null
    if (event.type === 'pointercancel') {
      editor.endDrag(true)
      return
    }
    if (ended.kind === 'pan') {
      if (!ended.moved && ended.deselect) editor.selectedId = null
      return
    }
    if (ended.kind === 'draw') {
      if (!ended.moved) editor.drag([...ended.base, createElement(ended.tool, ended.from, null, ended.id)])
      editor.endDrag()
      finishNew(ended.id, ended.tool)
      return
    }
    if (ended.moved) ended.finish?.()
    editor.endDrag()
  }

  function zoomWithWheel(event: WheelEvent) {
    event.preventDefault()
    // A pinch on a trackpad comes as a wheel with Ctrl and small steps; Firefox counts in lines
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    const box = stage?.getBoundingClientRect()
    if (!box) return
    const factor = Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002))
    view.zoomBy(factor, event.clientX - box.left, event.clientY - box.top)
  }

  // ---------- the chosen element ----------

  function changeSelected(changed: MapElement, key?: string) {
    editor.change(replaceElement(editor.elements, changed), key)
  }

  // One step with clearing the field: undo brings the label back with its text
  function removeEmptyLabel() {
    if (editor.selected?.type !== 'label') return
    editor.change(removeElement(editor.elements, editor.selected.id), `text:${editor.selected.id}`)
    editor.selectedId = null
  }

  function deleteSelected() {
    if (!editor.selected) return
    editor.change(removeElement(editor.elements, editor.selected.id))
    editor.selectedId = null
    // Its place in the page is gone together with the focus
    stage?.focus({ preventScroll: true })
  }

  function copySelected() {
    if (!editor.selected || refuseWhenFull()) return
    const copy = { ...moveElement(editor.selected, CELL, CELL), id: crypto.randomUUID() }
    editor.change([...editor.elements, copy])
    editor.selectedId = copy.id
  }

  function nudgeSelected(dx: number, dy: number) {
    const element = editor.selected
    if (!element) return
    const step = stepOf(element.type)
    if (element.type !== 'door') {
      changeSelected(moveElement(element, dx * step, dy * step), `move:${element.id}`)
      return
    }
    const place = placeInWall({ x: element.x + dx * step, y: element.y + dy * step }, editor.elements, element.width)
    if (place) changeSelected({ ...element, ...place }, `move:${element.id}`)
  }

  // ---------- the keyboard ----------

  function placeInMiddle() {
    if (!tool || refuseWhenFull()) return
    const { x, y } = view.toMap(width / 2, height / 2)
    const point = { x: x * MAP_WIDTH, y: y * MAP_HEIGHT }
    if (tool === 'door') {
      addDoor(point)
      return
    }
    const element = createElement(tool, point, null)
    editor.change([...editor.elements, element])
    finishNew(element.id, tool)
  }

  // One step back at a time, the window closes last
  function stepBack() {
    const { selectedId } = editor
    settleField()
    // An empty label has gone with its field: that was the step
    if (editor.selectedId !== selectedId) return
    if (gesture) {
      gesture = null
      editor.endDrag(true)
    } else if (tool) tool = null
    else if (editor.selectedId) editor.selectedId = null
    else close()
  }

  function controlWithKeys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      // Sections close their own panels on Esc: the key must not reach them from under the window
      event.stopPropagation()
      event.preventDefault()
      if (!saving) stepBack()
      return
    }
    // A field has its own undo, arrows and Delete
    if (saving || status !== 'ready' || isTextField(event.target) || event.altKey) return
    if (event.ctrlKey || event.metaKey) {
      // The place of the key: with a Russian layout `key` is another letter
      if (event.code === 'KeyZ' && !event.shiftKey) editor.undo()
      else if (event.code === 'KeyY' || event.code === 'KeyZ') editor.redo()
      else return
      event.preventDefault()
      return
    }
    const arrow = ARROWS[event.key]
    if (arrow && editor.selected) nudgeSelected(...arrow)
    else if (arrow) view.panBy(-arrow[0] * PAN_STEP_PX, -arrow[1] * PAN_STEP_PX)
    else if (event.key === 'Delete' || event.key === 'Backspace') deleteSelected()
    else if (event.key === '+' || event.key === '=') view.zoomBy(ZOOM_STEP)
    else if (event.key === '-') view.zoomBy(1 / ZOOM_STEP)
    else if (event.key === '0') view.reset()
    else if (event.key === 'Enter' && tool && event.target === stage) placeInMiddle()
    else return
    event.preventDefault()
  }

  // ---------- what is drawn over the map ----------

  // Map units in one screen pixel: handles keep their size at any zoom
  const unit = $derived(view.size.width ? MAP_WIDTH / view.size.width : 1)
  const GRID = [
    ...Array.from({ length: MAP_WIDTH / CELL - 1 }, (_, index) => `M${(index + 1) * CELL} 0V${MAP_HEIGHT}`),
    ...Array.from({ length: MAP_HEIGHT / CELL - 1 }, (_, index) => `M0 ${(index + 1) * CELL}H${MAP_WIDTH}`),
  ].join('')
  const SIDES = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
  ]
  function doorEnds(door: DoorElement, gap: number) {
    const angle = (door.angle * Math.PI) / 180
    return [-1, 1].map((side) => {
      const reach = side * (door.width / 2 + gap)
      return { side, x: door.x + Math.cos(angle) * reach, y: door.y + Math.sin(angle) * reach }
    })
  }
  const boxHandles = $derived.by(() => {
    const element = editor.selected
    if (!element || !hasBox(element)) return []
    const [a, b, , d] = cornersOf(element)
    return SIDES.filter(([x, y]) => !isRound(element) || (x && y)).map(([x, y]) => {
      const right = (x + 1) / 2
      const down = (y + 1) / 2
      return {
        side: { x, y },
        x: a.x + (b.x - a.x) * right + (d.x - a.x) * down,
        y: a.y + (b.y - a.y) * right + (d.y - a.y) * down,
      }
    })
  })
  const hint = $derived(notice || (tool ? toolOf(tool).hint : '') || 'Выбери элемент слева или нажми на готовый')
</script>

<!-- The focus is lost when the pressed button leaves the page: the key then goes past the window -->
<svelte:window
  onkeydowncapture={(event) => {
    if (document.activeElement === document.body) controlWithKeys(event)
  }}
/>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  class="map-editor"
  aria-label="Редактор карты"
  data-testid="map-editor"
  data-status={status}
  data-tool={tool}
  bind:this={dialog}
  onkeydown={controlWithKeys}
  oncancel={(event) => event.preventDefault()}
>
  <header class="map-editor-head">
    <label class="map-editor-name">
      <FieldLabel><span>Название карты</span><span>{locationTitle}</span></FieldLabel>
      <TextInput
        variant="title"
        data-testid="map-editor-name"
        maxlength={80}
        disabled={saving || status !== 'ready'}
        bind:value={label}
      />
    </label>
    <div class="map-editor-actions">
      <IconButton
        icon="undo"
        label="Отменить"
        data-testid="map-editor-undo"
        disabled={!editor.canUndo || saving}
        onclick={() => editor.undo()}
      />
      <IconButton
        icon="redo"
        label="Вернуть"
        data-testid="map-editor-redo"
        disabled={!editor.canRedo || saving}
        onclick={() => editor.redo()}
      />
      <SecondaryButton data-testid="map-editor-close" disabled={saving} onclick={close}>Закрыть</SecondaryButton>
      <PrimaryButton
        size="small"
        data-testid="map-editor-save"
        disabled={saving || status !== 'ready' || !(isDirty || isTyping)}
        onclick={async () => {
          if (await save()) onclose()
        }}
      >
        <span>{saving ? 'Сохранение' : opened && !isDirty && !isTyping ? 'Сохранено' : 'Сохранить карту'}</span>
      </PrimaryButton>
    </div>
  </header>

  {#if error}
    <StatusMessage tone="error" icon="alert" role="alert" data-testid="map-editor-error">{error}</StatusMessage>
  {/if}

  {#if status === 'loading'}
    <div class="map-editor-state"><CornerLoader>Открываем карту…</CornerLoader></div>
  {:else if status === 'failed'}
    <div class="map-editor-state">
      <NoticeBox data-testid="map-editor-load-error">
        Карта не загрузилась.
        {#snippet actions()}{#if auth.connectionError}<ConnectionWait />{:else}<SecondaryButton
              onclick={() => void load()}
            >
              Повторить
            </SecondaryButton>{/if}{/snippet}
      </NoticeBox>
    </div>
  {:else}
    <div class="map-editor-body" inert={saving}>
      <div class="map-editor-tools" role="group" aria-label="Элементы карты">
        <BlockTitle>Элементы</BlockTitle>
        {#each TOOL_GROUPS as group (group.id)}
          {@const isOpen = openGroup === group.id}
          <button
            type="button"
            class="map-editor-group"
            class:is-current={!isOpen && group.tools.some((item) => item.kind === tool)}
            aria-expanded={isOpen}
            aria-controls="map-editor-group-{group.id}"
            data-testid="map-editor-group-{group.id}"
            onclick={() => (openGroup = isOpen ? null : group.id)}
          >
            {group.label}<Icon name="chevron" />
          </button>
          <div class="map-editor-group-items" id="map-editor-group-{group.id}" hidden={!isOpen}>
            {#each group.tools as item (item.kind)}
              {@render toolButton(item)}
            {/each}
          </div>
        {/each}
        {@render toolButton(LABEL_TOOL)}
      </div>

      <div class="map-editor-middle">
        <div class="map-editor-field">
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="map-editor-stage"
            class:is-drawing={tool !== null}
            class:is-panning={isPanning}
            role="group"
            aria-label="Карта. Enter ставит выбранный элемент в середину, стрелки двигают карту или элемент"
            tabindex="0"
            data-testid="map-editor-stage"
            bind:this={stage}
            bind:clientWidth={width}
            bind:clientHeight={height}
            onpointerdown={press}
            onpointermove={move}
            onpointerup={release}
            onpointercancel={release}
            onwheel={zoomWithWheel}
          >
            <div
              class="map-editor-canvas"
              data-testid="map-editor-canvas"
              style:left="{view.origin.left}px"
              style:top="{view.origin.top}px"
              style:width="{view.size.width}px"
              style:height="{view.size.height}px"
            >
              <MapDrawing
                elements={editor.elements}
                interactive
                selectedId={editor.selectedId}
                onfocuselement={(id) => {
                  if (!tool && !gesture) editor.selectedId = id
                }}
              >
                <path class="map-editor-grid" d={GRID} stroke-width={unit}></path>
                {#if editor.selected}
                  {@const element = editor.selected}
                  <!-- No handles while drawing: the next room often starts in the corner of the previous one -->
                  <g class="map-editor-selection" data-testid="map-editor-selection" stroke-width={2 * unit}>
                    {#if hasPoints(element)}
                      <path d={pathOf(element)}></path>
                      {#each tool ? [] : middlesOf(element) as middle (middle.index)}
                        {@render handle(middle, MIDDLE_PX, { 'data-handle': 'middle', 'data-index': middle.index })}
                      {/each}
                      {#each tool ? [] : element.points as point, index (index)}
                        {@render handle(point, HANDLE_PX, { 'data-handle': 'point', 'data-index': index })}
                      {/each}
                    {:else if hasBox(element)}
                      <path
                        d="M{cornersOf(element)
                          .map(({ x, y }) => `${x} ${y}`)
                          .join('L')}Z"
                      ></path>
                      {#each tool ? [] : boxHandles as { side, ...point } (`${side.x},${side.y}`)}
                        {@render handle(point, HANDLE_PX, {
                          'data-handle': 'side',
                          'data-x': side.x,
                          'data-y': side.y,
                        })}
                      {/each}
                    {:else if element.type === 'label'}
                      {@const { width, height } = textBoxOf(element)}
                      <rect x={element.x - width / 2} y={element.y - height / 2} {width} {height}></rect>
                    {:else}
                      <rect
                        x={-element.width / 2}
                        y="-16"
                        width={element.width}
                        height="32"
                        transform="translate({element.x} {element.y}) rotate({element.angle})"
                      ></rect>
                      {#each tool ? [] : doorEnds(element, DOOR_HANDLE_GAP_PX * unit) as { side, ...point } (side)}
                        {@render handle(point, HANDLE_PX, { 'data-handle': 'end', 'data-x': side })}
                      {/each}
                    {/if}
                  </g>
                {/if}
              </MapDrawing>
            </div>
          </div>
          <div class="map-editor-select">
            <IconButton
              icon="cursor"
              size="large"
              label="Выбирать и двигать элементы"
              lit={tool === null}
              pulse={tool !== null}
              aria-pressed={tool === null}
              data-testid="map-editor-tool-select"
              onclick={() => chooseTool(null)}
            />
          </div>
        </div>
        <div class="map-editor-foot">
          <IconButton
            icon="minus"
            label="Отдалить"
            disabled={view.zoom <= MIN_ZOOM}
            onclick={() => view.zoomBy(1 / ZOOM_STEP)}
          />
          <span class="map-editor-zoom" data-testid="map-editor-zoom">{Math.round(view.zoom * 100)} %</span>
          <IconButton
            icon="plus"
            label="Приблизить"
            data-testid="map-editor-zoom-in"
            disabled={view.zoom >= MAX_ZOOM}
            onclick={() => view.zoomBy(ZOOM_STEP)}
          />
          <IconButton icon="fit" label="Вся карта" onclick={() => view.reset()} />
          <StatusMessage
            tone={notice ? 'error' : 'hint'}
            role="status"
            data-testid="map-editor-hint"
            data-notice={notice !== ''}
          >
            {hint}
          </StatusMessage>
        </div>
      </div>

      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="map-editor-side"
        oninput={(event) => (isTyping = event.target instanceof HTMLInputElement)}
        onfocusout={() => (isTyping = false)}
      >
        {#if editor.selected}
          <BlockTitle data-testid="map-editor-selected-title">
            {editor.selected.type === 'label' ? 'Подпись' : nameOf(editor.selected)}
          </BlockTitle>
          {#key editor.selected.id}
            <MapElementPanel
              bind:this={panel}
              element={editor.selected}
              onchange={changeSelected}
              oncopy={copySelected}
              onfront={() => editor.selected && editor.change(bringToFront(editor.elements, editor.selected.id))}
              ondelete={deleteSelected}
              onempty={removeEmptyLabel}
            />
          {/key}
        {:else}
          <BlockTitle>Как рисовать</BlockTitle>
          <ul>
            <li>Выбери элемент слева и протяни по карте. Одно нажатие ставит его в обычном размере.</li>
            <li>Элемент остаётся выбранным: можно сразу нарисовать ещё один.</li>
            <li>
              Кружок с курсором в углу карты или Esc заканчивает рисование. После этого нажми на готовый элемент, чтобы
              передвинуть его, изменить или удалить.
            </li>
            <li>Колесо приближает карту, приближенную можно двигать за пустое место.</li>
          </ul>
          <p>Клетки видишь только ты: на столе и в «Материалах» их нет.</p>
        {/if}
      </div>
    </div>
  {/if}
</dialog>

{#if guard.pending}
  <LeaveDialog
    text="Карта изменилась. Сохранить её?"
    saving={guard.saving}
    onsave={() => void guard.save()}
    ondiscard={() => guard.discard()}
    onstay={() => guard.stay()}
  />
{/if}

{#snippet toolButton(item: Tool)}
  <button
    type="button"
    class="map-editor-tool"
    class:is-selected={tool === item.kind}
    aria-pressed={tool === item.kind}
    data-testid="map-editor-tool-{item.kind}"
    onclick={() => chooseTool(item.kind)}
  >
    <span class="map-editor-tool-picture">
      <MapDrawing elements={item.sample} viewBox={[0, 0, 160, 110]} />
    </span>{item.label}
  </button>
{/snippet}

{#snippet handle(point: Point, size: number, data: Record<string, string | number>)}
  <g data-testid="map-editor-handle" {...data}>
    <circle class="map-editor-handle-hit" cx={point.x} cy={point.y} r={(HANDLE_HIT_PX / 2) * unit}></circle>
    <rect
      class="map-editor-handle"
      x={point.x - (size / 2) * unit}
      y={point.y - (size / 2) * unit}
      width={size * unit}
      height={size * unit}
    ></rect>
  </g>
{/snippet}

<style>
  .map-editor {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 16px;
    border: 0;
    background: var(--bg);
    color: var(--text);
    font: 400 13px/1.45 var(--font-text);
  }

  .map-editor[open] {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .map-editor-head {
    flex: none;
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 24px;
  }

  .map-editor-name {
    width: min(480px, 50%);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .map-editor-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .map-editor-state {
    flex: 1;
    display: grid;
    place-items: center;
  }

  .map-editor-body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr) 264px;
    gap: 16px;
  }

  .map-editor-tools,
  .map-editor-side {
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    border-radius: var(--radius-l);
    background: var(--surface-panel);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent);
  }

  .map-editor-side {
    gap: 16px;

    ul,
    p {
      margin: 0;
      color: var(--text-2);
    }

    ul {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 0 0 0 16px;
    }
  }

  .map-editor-group {
    flex: none;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-2) 25%, transparent);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1.2 var(--font-text);
    text-align: left;
    transition:
      box-shadow 0.2s,
      color 0.2s;

    :global(.icon) {
      width: 16px;
      height: 16px;
      flex: none;
      transition: transform 0.2s;
    }
  }

  .map-editor-group[aria-expanded='true'] {
    color: var(--text-strong);

    :global(.icon) {
      transform: rotate(180deg);
    }
  }

  /* The chosen element is inside a closed group */
  .map-editor-group.is-current {
    box-shadow: inset 0 0 0 1px var(--red);
    color: var(--text-strong);
  }

  .map-editor-group-items:not([hidden]) {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 12px;
  }

  .map-editor-tool {
    flex: none;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--radius-s);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    font: 500 13px/1.2 var(--font-text);
    text-align: left;
    transition:
      box-shadow 0.2s,
      color 0.2s;
  }

  .map-editor-tool.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 30%, transparent);
    color: var(--text-strong);
  }

  .map-editor-group:focus-visible,
  .map-editor-tool:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .map-editor-tool-picture {
    width: 48px;
    flex: none;
    display: grid;
    place-items: center;
  }

  .map-editor-middle {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .map-editor-field {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }

  .map-editor-select {
    z-index: 1;
    grid-area: 1 / 1;
    place-self: end;
    margin: 16px;
  }

  .map-editor-stage {
    position: relative;
    grid-area: 1 / 1;
    overflow: hidden;
    background: var(--surface-disabled);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent);
    cursor: grab;
    touch-action: none;
    user-select: none;

    :global([data-element-id]) {
      cursor: move;
    }
  }

  .map-editor-stage:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .map-editor-stage.is-panning {
    cursor: grabbing;
  }

  .map-editor-stage.is-drawing {
    cursor: crosshair;

    :global([data-element-id]) {
      cursor: crosshair;
    }
  }

  .map-editor-canvas {
    position: absolute;
  }

  .map-editor-grid {
    fill: none;
    stroke: color-mix(in srgb, var(--text-strong) 8%, transparent);
    pointer-events: none;
  }

  .map-editor-selection {
    fill: none;
    stroke: var(--cyan);
    pointer-events: none;
  }

  .map-editor-handle {
    fill: var(--bg);
  }

  .map-editor-handle-hit {
    fill: transparent;
    stroke: none;
    pointer-events: all;
    cursor: pointer;
  }

  .map-editor-foot {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;

    :global(.status-message) {
      margin-left: 8px;
    }
  }

  .map-editor-zoom {
    min-width: 52px;
    color: var(--text-2);
    font: 500 12px/1 var(--font-mono);
    text-align: center;
  }

  @media (hover: hover) {
    .map-editor-group:hover:not(.is-current),
    .map-editor-tool:hover:not(.is-selected) {
      box-shadow: inset 0 0 0 1px var(--cyan);
      color: var(--text-strong);
    }
  }
</style>

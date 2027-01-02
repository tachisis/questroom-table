<script lang="ts">
  // The map in the centre of the table: zoom, «look here», tokens. Behaviour: docs/map.md
  import { untrack } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import type { TableMap } from '../../repositories/game-table.ts'
  import type { MapPoint, TokenOwner } from '../../repositories/table-map.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { auth } from '../../stores/auth.svelte.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import { ownerKey, tableMap } from '../../stores/table-map.svelte.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import HorizontalScroller from '../../ui/HorizontalScroller.svelte'
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { characterDisplayName } from '../characters/display-name.ts'
  import { clampPoint, MAX_ZOOM, MIN_ZOOM, type MapView } from './map-view.svelte.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'
  import TableMapToken from './TableMapToken.svelte'
  import { isViewingAsPlayer } from '../../view-as/view-as.ts'

  interface Props {
    map: TableMap
    url: string | null
    // Kept by the screen: an open photo takes the map away, the zoom stays
    view: MapView
    hiddenFromPlayers: boolean
    isMaster: boolean
    profileId: ProfileId
    assets: Pick<TableAssetUrls, 'url'>
  }

  let { map, url, view, hiddenFromPlayers, isMaster, profileId, assets }: Props = $props()

  const ZOOM_STEP = 1.4
  const PAN_STEP_PX = 60
  const NUDGE_PX = 16
  const FINE_NUDGE_PX = 4
  // A shaking hand is not a drag
  const DRAG_THRESHOLD_PX = 5
  const HOLD_TO_POINT_MS = 500
  const TOKEN_GAP_PX = 64
  const TOKEN_RADIUS_PX = 22
  const POINT_EDGE_PX = 36
  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }

  interface Person {
    owner: TokenOwner
    key: string
    name: string
    title: string
    portraitUrl: string | null
    kind: 'player' | 'npc'
    own: boolean
    unknown: boolean
    ambush: boolean
  }

  interface TokenDrag {
    person: Person
    fromTray: boolean
    pointerId: number
    startX: number
    startY: number
    // From the pointer to the centre of the token
    offsetX: number
    offsetY: number
    moved: boolean
    // null: over the tray or outside the map, nothing will change
    point: MapPoint | null
  }

  let surface = $state<HTMLElement>()
  let tray = $state<HTMLElement>()
  let width = $state(0)
  let height = $state(0)
  let pointing = $state(false)
  let panning = $state(false)
  let selectedKey = $state<string | null>(null)
  let drag = $state<TokenDrag | null>(null)

  $effect.pre(() => view.open(map.id))
  $effect.pre(() => view.setBox(width, height))

  const people = $derived.by<Person[]>(() => {
    const players = gameTable.players.flatMap<Person>(({ id }) => {
      const character = gameTable.characters.find((item) => item.profile_id === id)
      if (!character) return []
      const owner: TokenOwner = { kind: 'profile', id }
      const name = profiles.nameOf(id)
      const fullName = characterDisplayName(character)
      return {
        owner,
        key: ownerKey(owner),
        name,
        title: fullName ? `${name} · ${fullName}` : name,
        portraitUrl: assets.url('portraits', character.portrait_path),
        kind: 'player',
        own: id === profileId,
        unknown: false,
        ambush: false,
      }
    })
    const npcs = gameTable.sceneNpcs.map<Person>((npc) => {
      const owner: TokenOwner = { kind: 'npc', id: npc.id }
      const name = npc.name || 'Неизвестный'
      return {
        owner,
        key: ownerKey(owner),
        name,
        title: name,
        portraitUrl: assets.url('portraits', npc.portrait_path),
        kind: 'npc',
        own: false,
        unknown: !npc.revealed,
        ambush: npc.ambush ?? false,
      }
    })
    return [...players, ...npcs]
  })

  // In the order of people, not of the rows: moving an element in the page would drop the pointer that holds it
  const placed = $derived(
    people.flatMap((person) => {
      const token = tableMap.tokens.find((item) => ownerKey(item.owner) === person.key)
      return token ? [{ person, x: token.x, y: token.y }] : []
    }),
  )
  // A token dragged out of the map stays where it was, one from the tray is nowhere yet
  const shown = $derived.by(() => {
    if (!drag?.moved || !drag.point) return placed
    const { person, point, fromTray } = drag
    if (fromTray) return [...placed, { person, ...point }]
    return placed.map((item) => (item.person.key === person.key ? { ...item, ...point } : item))
  })
  const missing = $derived(
    people.filter((person) => (isMaster || person.own) && !placed.some((item) => item.person.key === person.key)),
  )
  const selected = $derived(isMaster ? placed.find((item) => item.person.key === selectedKey)?.person : undefined)
  // The master puts NPCs on the map hidden from the players. Off when there is nobody left to hide:
  // a forgotten choice would hide an NPC added later.
  let placeInAmbush = $state(false)
  // Placed as hidden, but the server has not confirmed it. Until then the NPC only looks hidden: a failed save brings
  // it back to the tray, and the next press must not show it to the players.
  const unconfirmedAmbushes = new SvelteSet<string>()
  const canPlaceInAmbush = $derived(isMaster && missing.some((person) => person.kind === 'npc' && !person.ambush))
  $effect(() => {
    if (!canPlaceInAmbush && !people.some((person) => unconfirmedAmbushes.has(person.key))) placeInAmbush = false
  })
  const offline = $derived(auth.connectionError !== null)
  const canMove = (person: Person) => !offline && !isViewingAsPlayer && (isMaster || person.own)
  const canPoint = $derived(!hiddenFromPlayers && !offline && !isViewingAsPlayer)

  // «Look here» from the master moves the view, from a player it waits at the edge
  const seenPointIds = new Set<string>()
  $effect(() => {
    if (!view.ready) return
    for (const point of tableMap.points) {
      if (seenPointIds.has(point.id)) continue
      seenPointIds.add(point.id)
      untrack(() => {
        if (point.profileId === 'master' && !view.isVisible(point)) view.centerOn(point)
      })
    }
  })

  $effect(() => {
    if (!canPoint) pointing = false
  })

  // Its element is gone while the token was in the air: the NPC left the table, or somebody else placed or removed
  // the token. The browser then reports no end of the drag.
  $effect(() => {
    if (!drag) return
    const { key } = drag.person
    const isThere = drag.fromTray
      ? missing.some((person) => person.key === key)
      : placed.some(({ person }) => person.key === key)
    if (!isThere) drag = null
  })

  // The master switched the map under the hand: nothing lands on the new one.
  // Derived: every re-read of the scene brings a new object of the same map.
  const mapId = $derived(map.id)
  $effect(() => {
    void mapId
    return () => {
      drag = null
      selectedKey = null
      clearTimeout(holdTimer)
      pressStart = null
      pointers.clear()
      panning = false
    }
  })

  function toLocal(event: { clientX: number; clientY: number }) {
    const box = surface?.getBoundingClientRect()
    return { left: event.clientX - (box?.left ?? 0), top: event.clientY - (box?.top ?? 0) }
  }

  function readImageSize(event: Event & { currentTarget: Element }) {
    const image = event.currentTarget as HTMLImageElement
    view.setImage(image.naturalWidth, image.naturalHeight)
  }

  // ---------- the surface: pan, zoom, pointing ----------

  const pointers = new Map<number, { x: number; y: number }>()
  let pressStart: { x: number; y: number } | null = null
  let holdTimer: ReturnType<typeof setTimeout> | undefined

  function isOnMap(point: MapPoint) {
    return point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1
  }

  function pointAt(left: number, top: number) {
    pointing = false
    const point = view.toMap(left, top)
    if (view.ready && canPoint && isOnMap(point)) void tableMap.point(point)
  }

  function pressSurface(event: PointerEvent) {
    if (event.button !== 0 || !surface) return
    surface.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    clearTimeout(holdTimer)
    if (pointers.size > 1) {
      // Two fingers zoom, they do not click
      pressStart = null
      return
    }
    pressStart = { x: event.clientX, y: event.clientY }
    if (pointing || !canPoint) return
    const { left, top } = toLocal(event)
    holdTimer = setTimeout(() => {
      pressStart = null
      pointers.clear()
      pointAt(left, top)
    }, HOLD_TO_POINT_MS)
  }

  function moveSurface(event: PointerEvent) {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    if (pressStart) {
      if (Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) < DRAG_THRESHOLD_PX) return
      pressStart = null
      clearTimeout(holdTimer)
    }
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
    const next = { x: event.clientX, y: event.clientY }
    pointers.set(event.pointerId, next)
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y)
      const after = Math.hypot(next.x - other.x, next.y - other.y)
      view.panBy((next.x - previous.x) / 2, (next.y - previous.y) / 2)
      const middle = toLocal({ clientX: (next.x + other.x) / 2, clientY: (next.y + other.y) / 2 })
      if (before > 0) view.zoomBy(after / before, middle.left, middle.top)
      return
    }
    panning = true
    view.panBy(next.x - previous.x, next.y - previous.y)
  }

  function releaseSurface(event: PointerEvent) {
    clearTimeout(holdTimer)
    if (!pointers.delete(event.pointerId)) return
    panning = false
    if (!pressStart) return
    pressStart = null
    if (event.type === 'pointercancel') return
    if (pointing) {
      const { left, top } = toLocal(event)
      pointAt(left, top)
    } else selectedKey = null
  }

  function zoomWithWheel(event: WheelEvent) {
    event.preventDefault()
    // A pinch on a trackpad comes as a wheel with Ctrl and small steps; Firefox counts in lines
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    const { left, top } = toLocal(event)
    view.zoomBy(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), left, top)
  }

  function controlWithKeys(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const arrow = ARROWS[event.key]
    if (arrow) view.panBy(-arrow[0] * PAN_STEP_PX, -arrow[1] * PAN_STEP_PX)
    else if (event.key === '+' || event.key === '=') view.zoomBy(ZOOM_STEP)
    else if (event.key === '-') view.zoomBy(1 / ZOOM_STEP)
    else if (event.key === '0') view.reset()
    else if (event.key === 'Enter' && pointing) pointAt(width / 2, height / 2)
    else return
    event.preventDefault()
  }

  // Before the screen, which closes the photo and the panel on Esc
  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !(pointing || drag)) return
    pointing = false
    drag = null
    event.stopPropagation()
  }

  function togglePointing() {
    pointing = !pointing
    if (pointing) surface?.focus({ preventScroll: true })
  }

  // ---------- tokens ----------

  function isOver(element: HTMLElement | undefined, event: PointerEvent) {
    const box = element?.getBoundingClientRect()
    if (!box) return false
    return (
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom
    )
  }

  function pressToken(event: PointerEvent & { currentTarget: HTMLElement }, person: Person, at: MapPoint | null) {
    // Somebody else's token lets the press through to the map
    if (event.button !== 0 || !canMove(person)) return
    event.stopPropagation()
    if (drag) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const local = toLocal(event)
    const center = at ? view.toScreen(at) : local
    drag = {
      person,
      fromTray: !at,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: center.left - local.left,
      offsetY: center.top - local.top,
      moved: false,
      point: null,
    }
  }

  function moveToken(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId || !view.ready) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) return
    const { left, top } = toLocal(event)
    const inside = isOver(surface, event) && !(drag.fromTray && isOver(tray, event))
    drag.moved = true
    drag.point = inside ? clampPoint(view.toMap(left + drag.offsetX, top + drag.offsetY)) : null
  }

  function releaseToken(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId) return
    const { person, fromTray, moved, point } = drag
    // Placed first: the token must not jump back for a moment
    if (moved && point) placeToken(person, { ...point }, fromTray)
    drag = null
    // An NPC goes onto the map only where the master drags it: a stray press must not show it to the players
    if (!moved && !(fromTray && person.kind === 'npc')) pickToken(person, fromTray)
  }

  function placeToken(person: Person, point: MapPoint, fromTray: boolean) {
    // Hidden first: the token waits for it, and the players never see the place
    if (fromTray && placeInAmbush && person.kind === 'npc' && !person.ambush) void hideFromTray(person)
    void tableMap.place(person.owner, point)
  }

  async function hideFromTray(person: Person) {
    unconfirmedAmbushes.add(person.key)
    if (await gameTable.setNpcOnTable(person.owner.id, true, true)) unconfirmedAmbushes.delete(person.key)
  }

  function pickToken(person: Person, fromTray: boolean) {
    if (fromTray) {
      if (view.ready) placeToken(person, view.freePlace(placed, TOKEN_GAP_PX), fromTray)
    } else if (isMaster) selectedKey = person.key
  }

  // Pointer presses are handled above; a click without one comes from the keyboard or a screen reader
  function clickToken(event: MouseEvent, person: Person, fromTray: boolean) {
    if (event.detail === 0 && !isViewingAsPlayer) pickToken(person, fromTray)
  }

  function controlToken(event: KeyboardEvent, person: Person, at: MapPoint) {
    const arrow = ARROWS[event.key]
    if (arrow && canMove(person)) {
      const step = event.shiftKey ? FINE_NUDGE_PX : NUDGE_PX
      const { left, top } = view.toScreen(at)
      const point = clampPoint(view.toMap(left + arrow[0] * step, top + arrow[1] * step))
      void tableMap.place(person.owner, point)
      view.reveal(point, TOKEN_RADIUS_PX)
    } else if (event.key === 'Delete' && isMaster) void tableMap.remove(person.owner)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  function toggleAmbush(person: Person) {
    void gameTable.setNpcOnTable(person.owner.id, true, !person.ambush)
  }
</script>

<svelte:window onkeydowncapture={cancelOnEscape} />

<div class="table-map" data-testid="table-map" data-zoom={view.zoom.toFixed(2)} data-pointing={pointing}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="table-map-surface"
    class:is-zoomed={view.zoom > MIN_ZOOM}
    class:is-panning={panning}
    class:is-pointing={pointing}
    role="application"
    aria-label="Карта: {map.label}. Плюс и минус меняют масштаб, стрелки двигают карту"
    tabindex="0"
    data-testid="table-map-surface"
    bind:this={surface}
    bind:clientWidth={width}
    bind:clientHeight={height}
    onpointerdown={pressSurface}
    onpointermove={moveSurface}
    onpointerup={releaseSurface}
    onpointercancel={releaseSurface}
    onwheel={zoomWithWheel}
    onkeydown={controlWithKeys}
  >
    <div
      class="table-map-picture"
      class:is-ready={view.ready}
      style:left="{view.origin.left}px"
      style:top="{view.origin.top}px"
      style:width="{view.size.width}px"
      style:height="{view.size.height}px"
    >
      {#if url}
        <img
          src={url}
          alt="Карта: {map.label}"
          draggable="false"
          data-testid="table-map-image"
          onload={readImageSize}
        />
      {/if}
      {#each shown as { person, x, y } (person.key)}
        {@const dragged = drag?.moved && drag.person.key === person.key}
        <div
          class="table-map-place"
          class:is-dragged={dragged}
          class:is-front={person.own || person.key === selected?.key}
          class:is-movable={canMove(person)}
          style:left="{x * 100}%"
          style:top="{y * 100}%"
          data-testid="map-token"
          data-owner={person.key}
          data-x={x.toFixed(3)}
          data-y={y.toFixed(3)}
        >
          <TableMapToken
            name={person.name}
            kind={person.kind}
            portraitUrl={person.portraitUrl}
            own={person.own}
            unknown={person.unknown}
            ambush={person.ambush}
            selected={person.key === selected?.key}
            title={person.title}
            aria-label="Фишка: {person.title}{person.ambush ? ', в засаде' : ''}"
            tabindex={canMove(person) ? 0 : -1}
            onpointerdown={(event) => pressToken(event, person, { x, y })}
            onpointermove={moveToken}
            onpointerup={releaseToken}
            onlostpointercapture={() => (drag = null)}
            onclick={(event) => clickToken(event, person, false)}
            onfocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) view.reveal({ x, y }, TOKEN_RADIUS_PX)
            }}
            onkeydown={(event) => controlToken(event, person, { x, y })}
          />
        </div>
      {/each}
    </div>
  </div>

  {#if view.ready}
    {#each tableMap.points as point (point.id)}
      {@const visible = view.isVisible(point)}
      {@const place = visible ? view.toScreen(point) : view.toEdge(point, POINT_EDGE_PX)}
      {@const target = view.toScreen(point)}
      <div
        class="table-map-point"
        class:is-outside={!visible}
        style:left="{place.left}px"
        style:top="{place.top}px"
        data-testid="map-point"
        data-profile-id={point.profileId}
        data-visible={visible}
      >
        {#if visible}
          <i aria-hidden="true"></i><Icon name="target" />
        {:else}
          <span
            class="table-map-point-arrow"
            style:rotate="{Math.atan2(target.top - place.top, target.left - place.left)}rad"
          >
            <Icon name="arrow-right" />
          </span>
        {/if}
        <span class="table-map-point-name">{profiles.nameOf(point.profileId)}</span>
      </div>
    {/each}
  {/if}
  <p class="visually-hidden" aria-live="polite">
    {#each tableMap.points as point (point.id)}{profiles.nameOf(point.profileId)} указывает место на карте.{/each}
  </p>

  <div class="table-map-controls">
    {#if selected && !offline}
      <div class="table-map-selected" role="group" aria-label="Фишка: {selected.name}" data-testid="map-token-actions">
        <span>{selected.name}</span>
        {#if selected.kind === 'npc'}
          <SecondaryButton
            aria-pressed={selected.ambush}
            data-testid="map-token-ambush"
            onclick={() => selected && toggleAmbush(selected)}
          >
            <Icon name="mask" />
            {selected.ambush ? 'Вывести из засады' : 'В засаду'}
          </SecondaryButton>
        {/if}
        <SecondaryButton
          tone="danger"
          data-testid="map-token-remove"
          onclick={() => selected && void tableMap.remove(selected.owner)}
        >
          Убрать с карты
        </SecondaryButton>
      </div>
    {/if}
    <div class="table-map-toolbar">
      <div class="table-map-zoom" role="group" aria-label="Масштаб карты">
        <IconButton
          icon="minus"
          label="Отдалить карту"
          disabled={view.zoom <= MIN_ZOOM}
          data-testid="map-zoom-out"
          onclick={() => view.zoomBy(1 / ZOOM_STEP)}
        />
        <output data-testid="map-zoom-value">{Math.round(view.zoom * 100)}&nbsp;%</output>
        <IconButton
          icon="plus"
          label="Приблизить карту"
          disabled={view.zoom >= MAX_ZOOM}
          data-testid="map-zoom-in"
          onclick={() => view.zoomBy(ZOOM_STEP)}
        />
        <IconButton
          icon="fit"
          label="Вся карта"
          disabled={view.zoom <= MIN_ZOOM}
          data-testid="map-zoom-reset"
          onclick={() => view.reset()}
        />
        <IconButton
          icon="target"
          label={hiddenFromPlayers
            ? 'Карта скрыта от игроков, указать на ней нельзя'
            : pointing
              ? 'Нажми на карту, и место увидят все. Esc — отмена'
              : 'Указать место всем'}
          tone={pointing ? 'primary' : 'default'}
          aria-pressed={pointing}
          disabled={!canPoint}
          data-testid="map-point-toggle"
          onclick={togglePointing}
        />
      </div>
      {#if missing.length && view.ready && !offline}
        <div class="table-map-tray" data-testid="map-tray" bind:this={tray}>
          <FieldLabel as="p"><span>{isMaster ? 'Не на карте' : 'Поставь свою фишку'}</span></FieldLabel>
          {#if canPlaceInAmbush}
            <CheckboxField
              bind:checked={placeInAmbush}
              title="NPC с этой отметкой встанет на карту скрытым: игроки не увидят его, пока ты не выведешь его из засады"
              data-testid="map-tray-ambush"
            >
              В засаду
            </CheckboxField>
          {/if}
          <HorizontalScroller>
            <div class="table-map-tray-list" role="group" aria-label="Кого нет на карте">
              {#each missing as person (person.key)}
                <TableMapToken
                  compact
                  name={person.name}
                  kind={person.kind}
                  portraitUrl={person.portraitUrl}
                  own={person.own}
                  unknown={person.unknown}
                  ambush={person.ambush}
                  title="{person.kind === 'npc' ? 'Перетащи' : 'Поставить'} на карту: {person.name}"
                  aria-label="Поставить на карту: {person.name}{person.ambush ? ', в засаде' : ''}"
                  data-testid="map-tray-token"
                  data-owner={person.key}
                  onpointerdown={(event) => pressToken(event, person, null)}
                  onpointermove={moveToken}
                  onpointerup={releaseToken}
                  onlostpointercapture={() => (drag = null)}
                  onclick={(event) => clickToken(event, person, true)}
                />
              {/each}
            </div>
          </HorizontalScroller>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .table-map {
    position: absolute;
    inset: 0;
    overflow: clip;
  }

  .table-map-surface {
    position: absolute;
    inset: 0;

    /* clip, not hidden: the browser would scroll a hidden one to a focused token, past the view */
    overflow: clip;
    touch-action: none;
    user-select: none;
  }

  .table-map-surface:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }

  .table-map-surface.is-zoomed {
    cursor: grab;
  }

  .table-map-surface.is-panning {
    cursor: grabbing;
  }

  /* a press on a token points at its place too */
  .table-map-surface.is-pointing {
    cursor: crosshair;

    .table-map-place {
      pointer-events: none;
    }
  }

  .table-map-picture {
    position: absolute;
    visibility: hidden;

    > img {
      width: 100%;
      height: 100%;
      display: block;
    }
  }

  .table-map-picture.is-ready {
    visibility: visible;
  }

  /* Percents of the picture: the zoom moves a token at once, a new place of the token is animated */
  .table-map-place {
    position: absolute;
    z-index: 1;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    transition:
      left 0.3s ease-out,
      top 0.3s ease-out;
  }

  .table-map-place.is-front {
    z-index: 2;
  }

  .table-map-place.is-movable {
    :global(.map-token) {
      cursor: grab;
    }
  }

  .table-map-place.is-dragged {
    z-index: 3;
    transition: none;

    :global(.map-token) {
      cursor: grabbing;
    }
  }

  .table-map-point {
    position: absolute;
    z-index: 1;
    width: 44px;
    height: 44px;
    display: grid;
    margin: -22px 0 0 -22px;
    place-items: center;
    color: var(--cyan-light);
    filter: drop-shadow(0 0 4px var(--bg));
    pointer-events: none;

    > :global(.icon) {
      width: 36px;
      height: 36px;
    }

    i {
      position: absolute;
      inset: 0;
      border: 2px solid var(--cyan);
      border-radius: 50%;
      animation: map-point-ring 1.6s ease-out infinite;
    }
  }

  .table-map-point[data-profile-id='master'] {
    color: var(--red-text);

    i {
      border-color: var(--red);
    }
  }

  .table-map-point-arrow {
    width: 32px;
    height: 32px;
    display: grid;
    border-radius: 50%;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    place-items: center;

    :global(.icon) {
      width: 20px;
      height: 20px;
    }
  }

  .table-map-point-name {
    position: absolute;
    top: 100%;
    padding: 3px 6px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    font: 500 11px/1.2 var(--font-text);
    white-space: nowrap;
  }

  /* at the bottom edge the name would be cut off */
  .table-map-point.is-outside {
    .table-map-point-name {
      top: auto;
      bottom: 100%;
    }
  }

  .table-map-controls {
    position: absolute;
    z-index: 2;
    right: 12px;
    bottom: 12px;
    left: 12px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    pointer-events: none;

    > * {
      max-width: 100%;
      pointer-events: auto;
    }
  }

  .table-map-selected,
  .table-map-zoom,
  .table-map-tray {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px;
    background: color-mix(in srgb, var(--bg) 85%, transparent);
  }

  .table-map-selected {
    > span {
      min-width: 0;
      overflow: hidden;
      padding: 0 6px;
      color: var(--text);
      font: 400 13px/1.45 var(--font-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .table-map-toolbar {
    display: flex;
    align-items: stretch;
    gap: 8px;
  }

  .table-map-zoom {
    flex: none;

    output {
      width: 46px;
      color: var(--text-2);
      font: 500 13px/1 var(--font-mono);
      text-align: center;
    }
  }

  .table-map-tray {
    min-width: 0;
    padding: 4px 6px 4px 10px;

    :global(.field-label),
    :global(.checkbox-field) {
      flex: none;
    }
  }

  .table-map-tray-list {
    display: flex;
    gap: 8px;
    padding: 4px 6px 4px 2px;

    /* a finger scrolls the row sideways and pulls a token up onto the map */
    :global(.map-token) {
      flex: none;
      cursor: grab;
      touch-action: pan-x;
    }
  }

  @keyframes map-point-ring {
    from {
      opacity: 1;
      transform: scale(0.6);
    }

    to {
      opacity: 0;
      transform: scale(2.2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .table-map-place {
      transition: none;
    }

    .table-map-point {
      i {
        animation: none;
      }
    }
  }
</style>

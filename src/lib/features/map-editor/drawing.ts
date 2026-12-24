// The elements of a drawn map and their geometry (docs/map-editor.md). Nothing here knows about the page.
// Coordinates are units of the map, 1600 × 1000; one cell of the grid is 50.
export const MAP_WIDTH = 1600
export const MAP_HEIGHT = 1000
export const CELL = 50
export const MAX_ELEMENTS = 500
export const MAX_LABEL_LENGTH = 100
export const WALL_WIDTH = 10
// Half a cell is also the step of its width
const MIN_DOOR_WIDTH = CELL / 2
const DOOR_WIDTH = 75
// A door jumps to a wall that is this near
const DOOR_REACH = 60
// A door this near to a wall stands in it
const DOOR_TOLERANCE = 3
const LINE_HEIGHT = 1.2
// The dark edge of a letter, as a share of its size
export const TEXT_OUTLINE = 0.2

export interface Point {
  x: number
  y: number
}

// Rooms and objects are counted from their middle, angles are degrees clockwise
interface Box extends Point {
  id: string
  width: number
  height: number
}
export interface RoomElement extends Box {
  type: 'room'
  floor: 'light' | 'dark'
}
export interface WallElement {
  id: string
  type: 'wall'
  points: Point[]
}
export interface DoorElement extends Point {
  id: string
  type: 'door'
  angle: number
  width: number
  open: boolean
}
export interface RoadElement {
  id: string
  type: 'road'
  points: Point[]
  size: 'narrow' | 'medium' | 'wide'
}
export interface AreaElement {
  id: string
  type: 'area'
  points: Point[]
  surface: 'water' | 'green' | 'paved'
  smooth: boolean
}
export type ObjectShape = 'stairs' | 'sofa' | 'bed' | 'table' | 'armchair' | 'tree' | 'round' | 'box'
export interface ObjectElement extends Box {
  type: 'object'
  shape: ObjectShape
  angle: number
  // The caption in the middle; empty for none
  text: string
}
export interface LabelElement extends Point {
  id: string
  type: 'label'
  text: string
  size: 'small' | 'medium' | 'large'
}
export type MapElement =
  RoomElement | WallElement | DoorElement | RoadElement | AreaElement | ObjectElement | LabelElement
export type ElementType = MapElement['type']
// What the master puts on the map: for them every shape of an object is an element of its own
export type ElementKind = Exclude<ElementType, 'object'> | ObjectShape
type PointsElement = WallElement | RoadElement | AreaElement
type BoxElement = RoomElement | ObjectElement
type Segment = [Point, Point]

export const ROAD_WIDTHS = { narrow: 35, medium: 60, wide: 90 }
export const LABEL_SIZES = { small: 20, medium: 28, large: 40 }
export const CAPTION_SIZE = LABEL_SIZES.small
// From the ground up; inside one kind a later element lies above an earlier one
export const LAYERS: ElementType[] = ['area', 'road', 'room', 'wall', 'door', 'object', 'label']

export const hasPoints = (element: MapElement): element is PointsElement => 'points' in element
export const hasBox = (element: MapElement): element is BoxElement => 'height' in element
// Furniture and plain figures; a caption would cover the steps and the leaves
export const canHaveCaption = (element: MapElement): element is ObjectElement =>
  element.type === 'object' && element.shape !== 'stairs' && element.shape !== 'tree'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const snap = (value: number, step: number) => Math.round(value / step) * step
const angleOf = (element: MapElement) => (element.type === 'object' ? element.angle : 0)

function rotate({ x, y }: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180
  return { x: x * Math.cos(radians) - y * Math.sin(radians), y: x * Math.sin(radians) + y * Math.cos(radians) }
}

// Rooms and walls keep to the cells, so that neighbours share a wall; the rest may stand on half a cell
export const stepOf = (kind: ElementType | ElementKind) => (kind === 'room' || kind === 'wall' ? CELL : CELL / 2)

export function snapPoint(point: Point, step: number): Point {
  return { x: clamp(snap(point.x, step), 0, MAP_WIDTH), y: clamp(snap(point.y, step), 0, MAP_HEIGHT) }
}

// ---------- new elements ----------

// The size with one press
const STANDARD_SIZES: Record<'room' | 'area' | ObjectShape, [number, number]> = {
  room: [200, 150],
  area: [300, 200],
  stairs: [100, 100],
  sofa: [150, 75],
  bed: [100, 150],
  table: [100, 75],
  armchair: [75, 75],
  tree: [100, 100],
  round: [100, 100],
  box: [100, 100],
}
const CAPTIONS: Partial<Record<ObjectShape, string>> = {
  sofa: 'Диван',
  bed: 'Кровать',
  table: 'Стол',
  armchair: 'Кресло',
}

// Drawn from corner to corner, or put in place with one press: then `to` is null
export function createElement(
  kind: Exclude<ElementKind, 'door'>,
  from: Point,
  to: Point | null,
  id: string = crypto.randomUUID(),
): MapElement {
  const step = stepOf(kind)
  const start = snapPoint(from, step)
  const end = to && snapPoint(to, step)
  if (kind === 'label') return { id, type: kind, ...(end ?? start), text: 'Подпись', size: 'medium' }
  if (kind === 'wall' || kind === 'road') {
    const points = end && (end.x !== start.x || end.y !== start.y) ? [start, end] : lineAround(start)
    return kind === 'wall' ? { id, type: kind, points } : { id, type: kind, points, size: 'medium' }
  }

  const isDrawn = end && end.x !== start.x && end.y !== start.y
  let [width, height] = STANDARD_SIZES[kind]
  if (isDrawn) {
    width = Math.abs(end.x - start.x)
    height = Math.abs(end.y - start.y)
    if (isRoundShape(kind)) {
      // The longer side may not fit where the shorter one was drawn
      const roomX = end.x < start.x ? start.x : MAP_WIDTH - start.x
      const roomY = end.y < start.y ? start.y : MAP_HEIGHT - start.y
      width = height = Math.min(Math.max(width, height), roomX, roomY)
    }
  }
  // With one press the middle is there, and the corners still keep to the cells
  const left = isDrawn
    ? end.x < start.x
      ? start.x - width
      : start.x
    : clamp(snap(from.x - width / 2, step), 0, MAP_WIDTH - width)
  const top = isDrawn
    ? end.y < start.y
      ? start.y - height
      : start.y
    : clamp(snap(from.y - height / 2, step), 0, MAP_HEIGHT - height)
  if (kind === 'area') {
    const points = [
      { x: left, y: top },
      { x: left + width, y: top },
      { x: left + width, y: top + height },
      { x: left, y: top + height },
    ]
    return { id, type: kind, points, surface: 'green', smooth: true }
  }
  const box = { id, x: left + width / 2, y: top + height / 2, width, height }
  if (kind === 'room') return { ...box, type: kind, floor: 'light' }
  return { ...box, type: 'object', shape: kind, angle: 0, text: CAPTIONS[kind] ?? '' }
}

function lineAround({ x, y }: Point): Point[] {
  const left = clamp(x - 100, 0, MAP_WIDTH - 200)
  return [
    { x: left, y },
    { x: left + 200, y },
  ]
}

// ---------- doors stand in walls ----------

export function cornersOf(element: BoxElement): Point[] {
  const { x, y, width, height } = element
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const corner = rotate({ x: (sx * width) / 2, y: (sy * height) / 2 }, angleOf(element))
    return { x: x + corner.x, y: y + corner.y }
  })
}

function wallsOf(element: MapElement): Segment[] {
  if (element.type === 'wall') return element.points.slice(1).map((point, index) => [element.points[index], point])
  if (element.type !== 'room') return []
  const corners = cornersOf(element)
  return corners.map((corner, index) => [corner, corners[(index + 1) % 4]])
}

const lengthOf = ([a, b]: Segment) => Math.hypot(b.x - a.x, b.y - a.y)
const pointOn = ([a, b]: Segment, share: number) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share })
const directionOf = ([a, b]: Segment) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

function shareOn(segment: Segment, point: Point): number {
  const [a, b] = segment
  const length = lengthOf(segment)
  if (!length) return 0
  return clamp(((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2, 0, 1)
}

function distanceTo(segment: Segment, point: Point): number {
  const nearest = pointOn(segment, shareOn(segment, point))
  return Math.hypot(nearest.x - point.x, nearest.y - point.y)
}

type DoorPlace = Pick<DoorElement, 'x' | 'y' | 'angle' | 'width'>

// A door does not stick out of its wall: near the corner it moves back, in a short wall it gets narrower
function fitInto(segment: Segment, along: number, width: number): DoorPlace {
  const length = lengthOf(segment)
  const fitted = Math.max(MIN_DOOR_WIDTH, Math.min(width, length))
  const place = length > fitted ? clamp(along, fitted / 2, length - fitted / 2) : length / 2
  return { ...pointOn(segment, length ? place / length : 0), angle: directionOf(segment), width: fitted }
}

// The place in the nearest wall, or null when there is none around
export function placeInWall(point: Point, elements: MapElement[], width = DOOR_WIDTH): DoorPlace | null {
  let best: { segment: Segment; distance: number } | null = null
  for (const segment of elements.flatMap(wallsOf)) {
    const distance = distanceTo(segment, point)
    if (distance <= DOOR_REACH && (!best || distance < best.distance)) best = { segment, distance }
  }
  if (!best) return null
  const { segment } = best
  return fitInto(segment, snap(shareOn(segment, point) * lengthOf(segment), CELL / 2), width)
}

// The longest wall the door is in: a wall of two rooms is in the list twice
function wallOfDoor(door: DoorElement, elements: MapElement[]): Segment | undefined {
  const isParallel = (segment: Segment) => {
    const { y } = rotate({ x: 1, y: 0 }, directionOf(segment) - door.angle)
    return Math.abs(y) < 0.01
  }
  return elements
    .flatMap(wallsOf)
    .filter((segment) => isParallel(segment) && distanceTo(segment, door) <= DOOR_TOLERANCE)
    .toSorted((a, b) => lengthOf(b) - lengthOf(a))[0]
}

function fitDoor(door: DoorElement, elements: MapElement[]): DoorElement {
  const wall = wallOfDoor(door, elements)
  // Its part of the wall is gone: to the nearest one
  if (!wall) return { ...door, ...placeInWall(door, elements, door.width) }
  return { ...door, ...fitInto(wall, shareOn(wall, door) * lengthOf(wall), door.width), angle: door.angle }
}

// Pulls one end of the door along its wall: side is -1 or 1. The other end stays where it is.
export function resizeDoor(door: DoorElement, side: number, pointer: Point, elements: MapElement[]): DoorElement {
  const forward = rotate({ x: side, y: 0 }, door.angle)
  const anchor = { x: door.x - (forward.x * door.width) / 2, y: door.y - (forward.y * door.width) / 2 }
  const reach = (point: Point) => (point.x - anchor.x) * forward.x + (point.y - anchor.y) * forward.y
  const wall = wallOfDoor(door, elements)
  const free = wall ? Math.max(...wall.map(reach)) : door.width
  const width = Math.max(MIN_DOOR_WIDTH, Math.min(snap(reach(pointer), MIN_DOOR_WIDTH), free))
  return { ...door, x: anchor.x + (forward.x * width) / 2, y: anchor.y + (forward.y * width) / 2, width }
}

const standsIn = (door: DoorElement, element: MapElement) =>
  wallsOf(element).some((segment) => distanceTo(segment, door) <= DOOR_TOLERANCE)

// The uppermost room whose wall the door is in
export function roomOfDoor(door: DoorElement, elements: MapElement[]): RoomElement | undefined {
  return elements.findLast((element): element is RoomElement => element.type === 'room' && standsIn(door, element))
}

// Doors that would be left without a wall if the element went away. A door in a wall of two rooms stays with the other.
function ownDoors(element: MapElement, elements: MapElement[]): DoorElement[] {
  if (element.type !== 'room' && element.type !== 'wall') return []
  return elements.filter(
    (door): door is DoorElement =>
      door.type === 'door' &&
      standsIn(door, element) &&
      !elements.some((other) => other.id !== element.id && standsIn(door, other)),
  )
}

// ---------- changes: every one returns a new list ----------

// Puts the changed element in place of the old one; its own doors go along with their walls
export function replaceElement(elements: MapElement[], changed: MapElement): MapElement[] {
  const before = elements.find((element) => element.id === changed.id)
  if (!before) return elements
  const oldWalls = wallsOf(before)
  const newWalls = wallsOf(changed)
  const doors = new Set(ownDoors(before, elements))
  // With a point more or less the parts of a wall have other numbers, but the doors still stand where they stood
  const isSplit = oldWalls.length !== newWalls.length
  return elements.map((element) => {
    if (element === before) return changed.type === 'door' ? fitDoor(changed, elements) : changed
    if (element.type !== 'door' || !doors.has(element)) return element
    if (isSplit) return fitDoor(element, [changed])
    const index = oldWalls.findIndex((segment) => distanceTo(segment, element) <= DOOR_TOLERANCE)
    const wall = newWalls[index]
    if (!wall) return element
    // A point pulled onto its neighbour: the door waits there with its width for a wall it fits into
    if (!lengthOf(wall)) return { ...element, ...wall[0] }
    return { ...element, ...fitInto(wall, shareOn(oldWalls[index], element) * lengthOf(wall), element.width) }
  })
}

export function removeElement(elements: MapElement[], id: string): MapElement[] {
  const removed = elements.find((element) => element.id === id)
  if (!removed) return elements
  const gone = new Set<MapElement>([removed, ...ownDoors(removed, elements)])
  return elements.filter((element) => !gone.has(element))
}

export function bringToFront(elements: MapElement[], id: string): MapElement[] {
  const element = elements.find((item) => item.id === id)
  return element ? [...elements.filter((item) => item !== element), element] : elements
}

function boundsOf(element: MapElement) {
  const points = hasPoints(element) ? element.points : hasBox(element) ? cornersOf(element) : [element]
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

// By whole steps; the middle of the element stays on the map. Doors move with placeInWall instead.
export function moveElement(element: MapElement, dx: number, dy: number): MapElement {
  const step = stepOf(element.type)
  const { left, right, top, bottom } = boundsOf(element)
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
  const limit = (delta: number, from: number, size: number) => {
    const steps = Math.round(delta / step)
    return clamp(steps, Math.ceil(-from / step), Math.floor((size - from) / step)) * step
  }
  const x = limit(dx, middle.x, MAP_WIDTH)
  const y = limit(dy, middle.y, MAP_HEIGHT)
  if (hasPoints(element)) return { ...element, points: element.points.map((p) => ({ x: p.x + x, y: p.y + y })) }
  return { ...element, x: element.x + x, y: element.y + y }
}

// Pulls a side or a corner of a box: -1, 0 or 1 for each direction. The opposite one stays where it is.
export function resizeBox(element: BoxElement, side: Point, pointer: Point): BoxElement {
  const step = stepOf(element.type)
  const angle = angleOf(element)
  const toAnchor = rotate({ x: (-side.x * element.width) / 2, y: (-side.y * element.height) / 2 }, angle)
  const anchor = { x: element.x + toAnchor.x, y: element.y + toAnchor.y }
  const pulled = rotate({ x: pointer.x - anchor.x, y: pointer.y - anchor.y }, -angle)
  let width = side.x ? Math.max(step, snap(pulled.x * side.x, step)) : element.width
  let height = side.y ? Math.max(step, snap(pulled.y * side.y, step)) : element.height
  if (isRound(element)) width = height = Math.max(width, height)
  const toMiddle = rotate({ x: (side.x * width) / 2, y: (side.y * height) / 2 }, angle)
  return { ...element, x: anchor.x + toMiddle.x, y: anchor.y + toMiddle.y, width, height }
}

const isRoundShape = (kind: string) => kind === 'round' || kind === 'tree'
export const isRound = (element: MapElement) => element.type === 'object' && isRoundShape(element.shape)

export function movePoint<T extends PointsElement>(element: T, index: number, pointer: Point): T {
  const point = snapPoint(pointer, stepOf(element.type))
  return { ...element, points: element.points.map((item, i) => (i === index ? point : item)) }
}

export function insertPoint<T extends PointsElement>(element: T, index: number, point: Point): T {
  return { ...element, points: element.points.toSpliced(index, 0, point) }
}

// A point left on its neighbour is one point too many
export function dropRepeatedPoint<T extends PointsElement>(element: T, index: number): T {
  const { points } = element
  const isClosed = element.type === 'area'
  if (points.length <= (isClosed ? 3 : 2)) return element
  const neighbours = [index - 1, index + 1].map((i) => (isClosed ? points.at(i % points.length) : points[i]))
  const { x, y } = points[index]
  const isRepeated = neighbours.some((point) => point && point.x === x && point.y === y)
  return isRepeated ? { ...element, points: points.toSpliced(index, 1) } : element
}

// ---------- texts ----------

// The lines of a text around its middle: the page and the picture draw them from the same places
export function linesOf(text: string, { x, y }: Point, size: number): (Point & { line: string })[] {
  const lines = text.split('\n')
  const first = y + size * 0.35 - ((lines.length - 1) / 2) * size * LINE_HEIGHT
  return lines.map((line, index) => ({ line, x, y: first + index * size * LINE_HEIGHT }))
}

// About as large as the text: letters of the font are 0.6 of its size on average
export function textBoxOf({ text, size }: LabelElement) {
  const lines = text.split('\n')
  const longest = Math.max(...lines.map((line) => line.length))
  const letter = LABEL_SIZES[size]
  return { width: (longest * 0.6 + 1) * letter, height: (lines.length * LINE_HEIGHT + 0.3) * letter }
}

// ---------- paths ----------

const at = ({ x, y }: Point) => `${round(x)} ${round(y)}`
const round = (value: number) => Math.round(value * 10) / 10

// Smooth lines go through all their points (Catmull–Rom)
export function pathOf(element: PointsElement): string {
  const { points, type } = element
  const isClosed = type === 'area'
  const isSmooth = type === 'road' || (type === 'area' && element.smooth)
  if (!isSmooth) return `M${points.map(at).join('L')}${isClosed ? 'Z' : ''}`
  const get = (index: number) =>
    isClosed ? points[(index + points.length) % points.length] : points[clamp(index, 0, points.length - 1)]
  let path = `M${at(points[0])}`
  for (let i = 0; i < points.length - (isClosed ? 0 : 1); i += 1) {
    const [p0, p1, p2, p3] = [get(i - 1), get(i), get(i + 1), get(i + 2)]
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    path += `C${at(c1)} ${at(c2)} ${at(p2)}`
  }
  return isClosed ? `${path}Z` : path
}

// Where a new point can be pulled out: the middle of every side, with the place of the new point in the list
export function middlesOf(element: PointsElement): (Point & { index: number })[] {
  const { points } = element
  const isClosed = element.type === 'area'
  return points.flatMap((point, index) => {
    const next = points[index + 1] ?? (isClosed ? points[0] : undefined)
    return next ? [{ x: (point.x + next.x) / 2, y: (point.y + next.y) / 2, index: index + 1 }] : []
  })
}

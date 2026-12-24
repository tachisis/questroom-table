// The elements of a drawn map and their geometry (docs/map-editor.md). Nothing here knows about the page.
// Coordinates are units of the map, 1600 × 1000; one cell of the grid is 50.
export const MAP_WIDTH = 1600
export const MAP_HEIGHT = 1000
export const CELL = 50
export const MAX_ELEMENTS = 500
export const MAX_LABEL_LENGTH = 40
export const WALL_WIDTH = 10
export const DOOR_LENGTH = 70
// A door jumps to a wall that is this near
const DOOR_REACH = 60
// A door this near to a wall stands in it
const DOOR_TOLERANCE = 3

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
export interface ObjectElement extends Box {
  type: 'object'
  shape: 'box' | 'round' | 'stairs' | 'tree'
  angle: number
}
export interface LabelElement extends Point {
  id: string
  type: 'label'
  text: string
  size: 'small' | 'large'
}
export type MapElement =
  RoomElement | WallElement | DoorElement | RoadElement | AreaElement | ObjectElement | LabelElement
export type ElementType = MapElement['type']
type PointsElement = WallElement | RoadElement | AreaElement
type BoxElement = RoomElement | ObjectElement
type Segment = [Point, Point]

export const ROAD_WIDTHS = { narrow: 35, medium: 60, wide: 90 }
export const LABEL_SIZES = { small: 28, large: 40 }
// From the ground up; inside one kind a later element lies above an earlier one
export const LAYERS: ElementType[] = ['area', 'road', 'room', 'wall', 'door', 'object', 'label']

export const hasPoints = (element: MapElement): element is PointsElement => 'points' in element
export const hasBox = (element: MapElement): element is BoxElement => 'width' in element

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const snap = (value: number, step: number) => Math.round(value / step) * step
const angleOf = (element: MapElement) => (element.type === 'object' ? element.angle : 0)

function rotate({ x, y }: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180
  return { x: x * Math.cos(radians) - y * Math.sin(radians), y: x * Math.sin(radians) + y * Math.cos(radians) }
}

// Rooms and walls keep to the cells, so that neighbours share a wall; the rest may stand on half a cell
export const stepOf = (type: ElementType) => (type === 'room' || type === 'wall' ? CELL : CELL / 2)

export function snapPoint(point: Point, step: number): Point {
  return { x: clamp(snap(point.x, step), 0, MAP_WIDTH), y: clamp(snap(point.y, step), 0, MAP_HEIGHT) }
}

// ---------- new elements ----------

// Drawn from corner to corner, or put in place with one press: then `to` is null
export function createElement(
  type: Exclude<ElementType, 'door'>,
  from: Point,
  to: Point | null,
  id: string = crypto.randomUUID(),
): MapElement {
  const step = stepOf(type)
  const start = snapPoint(from, step)
  const end = to && snapPoint(to, step)
  if (type === 'label') return { id, type, ...(end ?? start), text: 'Подпись', size: 'small' }
  if (type === 'wall' || type === 'road') {
    const points = end && (end.x !== start.x || end.y !== start.y) ? [start, end] : lineAround(start)
    return type === 'wall' ? { id, type, points } : { id, type, points, size: 'medium' }
  }

  const isDrawn = end && end.x !== start.x && end.y !== start.y
  const standard = { room: [200, 150], area: [300, 200], object: [100, 100] }[type]
  const width = isDrawn ? Math.abs(end.x - start.x) : standard[0]
  const height = isDrawn ? Math.abs(end.y - start.y) : standard[1]
  // With one press the middle is there, and the corners still keep to the cells
  const left = isDrawn ? Math.min(start.x, end.x) : clamp(snap(from.x - width / 2, step), 0, MAP_WIDTH - width)
  const top = isDrawn ? Math.min(start.y, end.y) : clamp(snap(from.y - height / 2, step), 0, MAP_HEIGHT - height)
  if (type === 'area') {
    const points = [
      { x: left, y: top },
      { x: left + width, y: top },
      { x: left + width, y: top + height },
      { x: left, y: top + height },
    ]
    return { id, type, points, surface: 'green', smooth: true }
  }
  const box = { id, x: left + width / 2, y: top + height / 2, width, height }
  return type === 'room' ? { ...box, type, floor: 'light' } : { ...box, type, shape: 'box', angle: 0 }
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

// The place in the nearest wall, or null when there is none around
export function placeInWall(point: Point, elements: MapElement[]): (Point & { angle: number }) | null {
  let best: { segment: Segment; distance: number } | null = null
  for (const segment of elements.flatMap(wallsOf)) {
    const distance = distanceTo(segment, point)
    if (distance <= DOOR_REACH && (!best || distance < best.distance)) best = { segment, distance }
  }
  if (!best) return null
  const { segment } = best
  const length = lengthOf(segment)
  const along = snap(shareOn(segment, point) * length, CELL / 2)
  // A door does not stick out of the corner; in a wall shorter than itself it stands in the middle
  const place = length > DOOR_LENGTH ? clamp(along, DOOR_LENGTH / 2, length - DOOR_LENGTH / 2) : length / 2
  return { ...pointOn(segment, length ? place / length : 0), angle: directionOf(segment) }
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
  return elements.map((element) => {
    if (element === before) return changed
    if (element.type !== 'door' || !doors.has(element)) return element
    const index = oldWalls.findIndex((segment) => distanceTo(segment, element) <= DOOR_TOLERANCE)
    const wall = newWalls[index]
    if (!wall) return element
    return { ...element, ...pointOn(wall, shareOn(oldWalls[index], element)), angle: directionOf(wall) }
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

export const isRound = (element: MapElement) =>
  element.type === 'object' && (element.shape === 'round' || element.shape === 'tree')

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

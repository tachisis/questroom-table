import { test, expect } from '@playwright/test'
import {
  createElement,
  dropRepeatedPoint,
  insertPoint,
  linesOf,
  middlesOf,
  moveElement,
  movePoint,
  pathOf,
  placeInWall,
  removeElement,
  replaceElement,
  resizeBox,
  resizeDoor,
  type DoorElement,
  type MapElement,
  type RoomElement,
  type WallElement,
} from '../src/lib/features/map-editor/drawing.ts'

// The geometry of the map editor (docs/map-editor.md), without a browser

const room = (id: string, x: number, y: number, width: number, height: number): RoomElement => ({
  id,
  type: 'room',
  x,
  y,
  width,
  height,
  floor: 'light',
})
const doorAt = (x: number, y: number, elements: MapElement[]): DoorElement => {
  const place = placeInWall({ x, y }, elements)
  if (!place) throw new Error('no wall here')
  return { id: 'door', type: 'door', open: false, ...place }
}

test('новый элемент встаёт по клеткам, протянутый и поставленный одним нажатием', () => {
  expect(createElement('room', { x: 108, y: 90 }, { x: 392, y: 260 }, 'a')).toMatchObject({
    x: 250,
    y: 175,
    width: 300,
    height: 150,
  })
  // From right to left and up
  expect(createElement('box', { x: 200, y: 200 }, { x: 124, y: 151 }, 'a')).toMatchObject({
    x: 162.5,
    y: 175,
    width: 75,
    height: 50,
  })
  // A round one takes the longer side and grows from where the drag began
  expect(createElement('round', { x: 200, y: 200 }, { x: 100, y: 150 }, 'a')).toMatchObject({
    x: 150,
    y: 150,
    width: 100,
    height: 100,
  })
  expect(createElement('sofa', { x: 500, y: 500 }, null, 'a')).toMatchObject({ type: 'object', text: 'Диван' })
  // At the edge of the map it is as large as there is room
  expect(createElement('tree', { x: 1500, y: 100 }, { x: 1590, y: 500 }, 'a')).toMatchObject({ x: 1550, width: 100 })
  // In the corner of the map it still fits whole
  expect(createElement('room', { x: 3, y: 996 }, null, 'a')).toMatchObject({ x: 100, y: 925, width: 200, height: 150 })
  expect(createElement('wall', { x: 100, y: 100 }, { x: 110, y: 104 }, 'a')).toMatchObject({
    points: [
      { x: 0, y: 100 },
      { x: 200, y: 100 },
    ],
  })
})

test('дверь встаёт в ближайшую стену, не вылезает из угла и без стены не ставится', () => {
  const elements = [room('a', 200, 200, 200, 200)]
  expect(placeInWall({ x: 210, y: 120 }, elements)).toMatchObject({ x: 200, y: 100, angle: 0 })
  expect(placeInWall({ x: 310, y: 195 }, elements)).toMatchObject({ x: 300, y: 200, angle: 90 })
  expect(placeInWall({ x: 100, y: 130 }, elements)?.y).toBeCloseTo(137.5)
  expect(placeInWall({ x: 200, y: 200 }, elements)).toBeNull()
  expect(placeInWall({ x: 200, y: 200 }, [])).toBeNull()
})

test('ширина двери: тянется с одного края, не выходит за стену и идёт за ней', () => {
  const elements: MapElement[] = [room('a', 200, 200, 200, 200)]
  const door = doorAt(200, 100, elements)
  expect(door.width).toBe(75)
  // The right end is pulled, the left one stays at 162.5
  const wide = resizeDoor(door, 1, { x: 265, y: 130 }, elements)
  expect(wide).toMatchObject({ x: 212.5, y: 100, width: 100 })
  // As far as the corner and no further
  expect(resizeDoor(door, 1, { x: 900, y: 100 }, elements)).toMatchObject({ x: 231.25, width: 137.5 })
  expect(resizeDoor(door, 1, { x: 0, y: 100 }, elements).width).toBe(25)
  // Typed in the panel: too wide for the wall, then the wall gets shorter
  const [, typed] = replaceElement([...elements, door], { ...door, width: 500 })
  expect(typed).toMatchObject({ x: 200, width: 200 })
  const [shorter, fitted] = replaceElement([elements[0], typed], room('a', 200, 200, 100, 200))
  expect(shorter).toMatchObject({ width: 100 })
  expect(fitted).toMatchObject({ x: 200, y: 100, width: 100 })
  // Brought to another wall it keeps its width
  expect(placeInWall({ x: 300, y: 200 }, elements, 150)).toMatchObject({ x: 300, y: 200, angle: 90, width: 150 })
})

test('строки подписи стоят вокруг её середины', () => {
  expect(linesOf('Зал', { x: 100, y: 100 }, 20)).toEqual([{ line: 'Зал', x: 100, y: 107 }])
  expect(linesOf('Старый\nзал', { x: 100, y: 100 }, 20).map(({ y }) => y)).toEqual([95, 119])
})

test('двери идут за своей стеной, а в общей стене двух помещений остаются', () => {
  const left = room('a', 200, 200, 200, 200)
  const right = room('b', 400, 200, 200, 200)
  const own = { ...doorAt(200, 100, [left]), id: 'own' }
  const shared = { ...doorAt(300, 200, [left]), id: 'shared' }
  const elements: MapElement[] = [left, right, own, shared]

  const moved = replaceElement(elements, moveElement(left, 0, 100))
  expect(moved.find((item) => item.id === 'own')).toMatchObject({ x: 200, y: 200 })
  expect(moved.find((item) => item.id === 'shared')).toMatchObject({ x: 300, y: 200 })

  // The left side goes away: the door in the upper wall keeps its share of it
  const wider = replaceElement(elements, resizeBox(left, { x: -1, y: 0 }, { x: 0, y: 0 }))
  expect(wider[0]).toMatchObject({ x: 150, width: 300 })
  expect(wider.find((item) => item.id === 'own')).toMatchObject({ x: 150, y: 100 })

  expect(removeElement(elements, 'a').map((item) => item.id)).toEqual(['b', 'shared'])
  // The original list is not touched: undo goes back to it
  expect(elements[0]).toBe(left)
})

test('точка стены добавляется посередине, а на соседней пропадает', () => {
  const wall: WallElement = {
    id: 'wall',
    type: 'wall',
    points: [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
    ],
  }
  const [middle] = middlesOf(wall)
  expect(middle).toEqual({ x: 200, y: 100, index: 1 })
  const bent = movePoint(insertPoint(wall, 1, middle), 1, { x: 210, y: 190 })
  expect(pathOf(bent)).toBe('M100 100L200 200L300 100')
  expect(dropRepeatedPoint(bent, 1)).toBe(bent)
  expect(dropRepeatedPoint(movePoint(bent, 1, { x: 300, y: 100 }), 1)).toEqual(wall)
  // Two points are the least a wall can have
  const short = movePoint(wall, 1, { x: 100, y: 100 })
  expect(dropRepeatedPoint(short, 1)).toBe(short)
})

test('точка, добавленная в стену или убранная из неё, не переставляет двери', () => {
  const wall: WallElement = {
    id: 'wall',
    type: 'wall',
    points: [
      { x: 200, y: 200 },
      { x: 600, y: 200 },
      { x: 600, y: 800 },
    ],
  }
  const first = { ...doorAt(300, 200, [wall]), id: 'first' }
  const secondHalf = { ...doorAt(500, 200, [wall]), id: 'second-half' }
  const middle = { ...doorAt(400, 200, [wall]), id: 'middle' }
  const next = { ...doorAt(600, 500, [wall]), id: 'next' }
  const elements: MapElement[] = [wall, first, secondHalf, middle, next]
  const split = insertPoint(wall, 1, { x: 400, y: 200 })
  const withPoint = replaceElement(elements, split)
  expect(withPoint.slice(1, 3)).toEqual([first, secondHalf])
  expect(withPoint[4]).toEqual(next)
  // A door across the new point moves over to one side of it
  expect(withPoint[3]).toMatchObject({ x: 362.5, y: 200, width: 75 })

  // The new point goes down: every door follows its own part
  const bent = replaceElement(withPoint, movePoint(split, 1, { x: 400, y: 400 }))
  expect(bent.find((item) => item.id === 'first')).toMatchObject({ x: 300, y: 300 })
  expect(bent.find((item) => item.id === 'second-half')).toMatchObject({ x: 500, y: 300 })
  expect(bent.find((item) => item.id === 'next')).toEqual(next)

  // The point is brought to the end and goes away; the door of the vanished part stays in the wall
  const shut = replaceElement(withPoint, movePoint(split, 1, { x: 600, y: 200 }))
  const shorter = replaceElement(shut, dropRepeatedPoint(shut[0] as WallElement, 1))
  expect(shorter[0]).toEqual(wall)
  expect(shorter.find((item) => item.id === 'first')).toMatchObject({ x: 400, y: 200, width: 75 })
  expect(shorter.find((item) => item.id === 'second-half')).toMatchObject({ width: 75 })
  expect(shorter.find((item) => item.id === 'next')).toEqual(next)
})

test('повёрнутый предмет тянется за угол, противоположный стоит на месте', () => {
  const object = createElement('box', { x: 100, y: 100 }, { x: 300, y: 200 }, 'a')
  if (object.type !== 'object') throw new Error('not an object')
  // A quarter turn: the picture is 100 wide and 200 high, its left top corner is (150, 50)
  const pulled = resizeBox({ ...object, angle: 90 }, { x: 1, y: -1 }, { x: 300, y: 350 })
  expect(pulled.width).toBe(300)
  expect(pulled.height).toBe(150)
  expect(pulled.x).toBeCloseTo(225)
  expect(pulled.y).toBeCloseTo(200)
  // A round one stays round
  expect(resizeBox({ ...object, width: 100, shape: 'tree' }, { x: 1, y: 1 }, { x: 400, y: 200 })).toMatchObject({
    width: 250,
    height: 250,
  })
})

test('элемент не увести за край карты целиком', () => {
  const moved = moveElement(room('a', 200, 200, 200, 200), -5000, 5000)
  expect(moved).toMatchObject({ x: 0, y: 1000 })
})

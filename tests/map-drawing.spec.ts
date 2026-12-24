import { test, expect } from '@playwright/test'
import {
  createElement,
  dropRepeatedPoint,
  insertPoint,
  middlesOf,
  moveElement,
  movePoint,
  pathOf,
  placeInWall,
  removeElement,
  replaceElement,
  resizeBox,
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
  expect(createElement('object', { x: 200, y: 200 }, { x: 124, y: 151 }, 'a')).toMatchObject({
    x: 162.5,
    y: 175,
    width: 75,
    height: 50,
  })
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
  expect(placeInWall({ x: 100, y: 130 }, elements)?.y).toBeCloseTo(135)
  expect(placeInWall({ x: 200, y: 200 }, elements)).toBeNull()
  expect(placeInWall({ x: 200, y: 200 }, [])).toBeNull()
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

test('повёрнутый предмет тянется за угол, противоположный стоит на месте', () => {
  const object = createElement('object', { x: 100, y: 100 }, { x: 300, y: 200 }, 'a')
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

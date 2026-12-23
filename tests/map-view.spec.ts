import { test, expect } from '@playwright/test'
import { SITE_PATH } from '../src/game/game.ts'

// The geometry of the map, in the browser: MapView is a rune class, so Vite has to compile it
type MapViewModule = typeof import('../src/lib/features/table/map-view.svelte.ts')
const MODULE = `${SITE_PATH}src/lib/features/table/map-view.svelte.ts`

test('карта вписана целиком, приближается к указателю и не уходит за край', async ({ page }) => {
  await page.goto('./')
  const result = await page.evaluate(async (path) => {
    const { MapView } = (await import(/* @vite-ignore */ path)) as MapViewModule
    const view = new MapView()
    view.open('map-1')
    view.setBox(1000, 500)
    view.setImage(400, 400)
    const whole = { ...view.size, ...view.origin }

    const before = view.toMap(600, 400)
    view.zoomBy(4, 600, 400)
    const after = view.toMap(600, 400)

    view.panBy(5000, 5000)
    const corner = { ...view.origin }
    view.panBy(0, -5000)
    const bottom = view.origin.top + view.size.height
    view.zoomBy(100)
    const maximum = view.zoom

    view.centerOn({ x: 0.5, y: 0.5 })
    const middle = { ...view.toScreen({ x: 0.5, y: 0.5 }) }
    const isFarVisible = view.isVisible({ x: 0.95, y: 0.5 })
    const edge = view.toEdge({ x: 0.95, y: 0.5 }, 30)

    // The same map keeps its zoom, another one opens whole
    view.open('map-1')
    const kept = view.zoom
    view.open('map-2')
    return { whole, before, after, corner, bottom, maximum, middle, isFarVisible, edge, kept, reset: view.zoom }
  }, MODULE)

  expect(result.whole).toEqual({ width: 500, height: 500, left: 250, top: 0 })
  expect(result.after.x).toBeCloseTo(result.before.x)
  expect(result.after.y).toBeCloseTo(result.before.y)
  expect(result.corner).toEqual({ left: 0, top: 0 })
  // The map ends 96 px above the bottom: the buttons are there
  expect(result.bottom).toBeCloseTo(404)
  expect(result.maximum).toBe(5)
  expect(result.middle).toEqual({ left: 500, top: 250 })
  expect(result.isFarVisible).toBe(false)
  expect(result.edge.left).toBeCloseTo(970)
  expect(result.edge.top).toBeCloseTo(250)
  expect(result.kept).toBe(5)
  expect(result.reset).toBe(1)
})

test('новые фишки встают рядом, а не друг на друга', async ({ page }) => {
  await page.goto('./')
  const gaps = await page.evaluate(async (path) => {
    const { MapView } = (await import(/* @vite-ignore */ path)) as MapViewModule
    const view = new MapView()
    view.open('map-1')
    view.setBox(800, 600)
    view.setImage(800, 600)
    const places: { x: number; y: number }[] = []
    for (let index = 0; index < 12; index += 1) places.push(view.freePlace(places, 64))
    const screen = places.map((place) => view.toScreen(place))
    return screen.flatMap((a, index) => screen.slice(index + 1).map((b) => Math.hypot(a.left - b.left, a.top - b.top)))
  }, MODULE)
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(63)
})

// Zoom and position of the map on this participant's screen (docs/map.md, «Приближение»). Nothing here is shared.
import type { MapPoint } from '../../repositories/table-map.ts'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
// A zoomed map can be pulled up this much further: a token at its bottom edge comes out from under the buttons
const CONTROLS_HEIGHT_PX = 96

export interface Size {
  width: number
  height: number
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function clampPoint(point: MapPoint): MapPoint {
  return { x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1) }
}

export class MapView {
  zoom = $state(MIN_ZOOM)
  // The point of the map in the middle of the block
  #center = $state<MapPoint>({ x: 0.5, y: 0.5 })
  #box = $state<Size>({ width: 0, height: 0 })
  #image = $state<Size>({ width: 0, height: 0 })
  #mapId: string | null = null

  // The picture at the current zoom, in screen pixels
  readonly size = $derived.by<Size>(() => {
    const { width, height } = this.#image
    if (!width || !height) return { width: 0, height: 0 }
    const scale = Math.min(this.#box.width / width, this.#box.height / height) * this.zoom
    return { width: width * scale, height: height * scale }
  })

  readonly #visibleCenter = $derived.by<MapPoint>(() => ({
    x: keepInside(this.#center.x, this.#box.width, this.size.width),
    y: keepInside(this.#center.y, this.#box.height, this.size.height, CONTROLS_HEIGHT_PX),
  }))

  readonly ready = $derived(this.size.width > 0)
  readonly origin = $derived({
    left: this.#box.width / 2 - this.#visibleCenter.x * this.size.width,
    top: this.#box.height / 2 - this.#visibleCenter.y * this.size.height,
  })

  // Another map opens whole; the same one keeps its zoom, also after a photo
  open(mapId: string) {
    if (mapId === this.#mapId) return
    this.#mapId = mapId
    this.#image = { width: 0, height: 0 }
    this.reset()
  }

  reset() {
    this.zoom = MIN_ZOOM
    this.#center = { x: 0.5, y: 0.5 }
  }

  setBox(width: number, height: number) {
    this.#box = { width, height }
  }

  setImage(width: number, height: number) {
    this.#image = { width, height }
  }

  // Screen coordinates are counted from the left top corner of the block
  toMap(left: number, top: number): MapPoint {
    return { x: (left - this.origin.left) / this.size.width, y: (top - this.origin.top) / this.size.height }
  }

  toScreen(point: MapPoint) {
    return { left: this.origin.left + point.x * this.size.width, top: this.origin.top + point.y * this.size.height }
  }

  // The place under the given screen point stays where it is; without one it is the middle of the block
  zoomBy(factor: number, left = this.#box.width / 2, top = this.#box.height / 2) {
    if (!this.ready) return
    const anchor = this.toMap(left, top)
    this.zoom = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM)
    this.#center = {
      x: anchor.x + (this.#box.width / 2 - left) / this.size.width,
      y: anchor.y + (this.#box.height / 2 - top) / this.size.height,
    }
    this.#center = this.#visibleCenter
  }

  panBy(dx: number, dy: number) {
    if (!this.ready) return
    const { x, y } = this.#visibleCenter
    this.#center = { x: x - dx / this.size.width, y: y - dy / this.size.height }
    this.#center = this.#visibleCenter
  }

  centerOn(point: MapPoint) {
    this.#center = point
    this.#center = this.#visibleCenter
  }

  isVisible(point: MapPoint) {
    const { left, top } = this.toScreen(point)
    return left >= 0 && top >= 0 && left <= this.#box.width && top <= this.#box.height
  }

  // For a token reached with the keyboard: brings it out from behind the edge or from under the buttons
  reveal(point: MapPoint, margin: number) {
    const { left, top } = this.toScreen(point)
    const isClear =
      left >= margin &&
      top >= margin &&
      left <= this.#box.width - margin &&
      top <= this.#box.height - CONTROLS_HEIGHT_PX - margin
    if (!isClear) this.centerOn(point)
  }

  // The same place, moved to the edge of the block when it is behind it
  toEdge(point: MapPoint, margin: number) {
    const { left, top } = this.toScreen(point)
    return {
      left: clamp(left, margin, Math.max(margin, this.#box.width - margin)),
      top: clamp(top, margin, Math.max(margin, this.#box.height - margin)),
    }
  }

  // The middle of the visible part, or the nearest free place around it
  freePlace(taken: MapPoint[], gap: number): MapPoint {
    const middle = { left: this.#box.width / 2, top: this.#box.height / 2 }
    const busy = taken.map((point) => this.toScreen(point))
    const isFree = (left: number, top: number) =>
      busy.every((item) => Math.hypot(item.left - left, item.top - top) >= gap)
    // Rings around the middle: 1, 8, 16, 24… places
    for (let ring = 0; ring < 12; ring++) {
      const count = Math.max(1, ring * 8)
      for (let index = 0; index < count; index++) {
        const angle = (index / count) * 2 * Math.PI
        const left = middle.left + Math.cos(angle) * ring * gap
        const top = middle.top + Math.sin(angle) * ring * gap
        const point = this.toMap(left, top)
        const inside = point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1
        if (inside && this.isVisible(point) && isFree(left, top)) return point
      }
    }
    return clampPoint(this.toMap(middle.left, middle.top))
  }
}

// The table's one. Outlives the screen: a look into another section does not reset the zoom.
export const tableMapView = new MapView()

// While the picture is smaller than the block it stands in the middle, a bigger one has no empty field at its edges, except the extra one
function keepInside(center: number, box: number, picture: number, extraAtEnd = 0) {
  if (!picture || picture <= box) return 0.5
  const half = box / 2 / picture
  return clamp(center, half, 1 - half + extraAtEnd / picture)
}

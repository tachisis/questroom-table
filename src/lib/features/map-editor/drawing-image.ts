// The drawn map as a picture for the table and «Материалы»
import { flushSync, mount, unmount } from 'svelte'
import { ImageProcessingError, MAP_IMAGE_LIMITS, prepareImage } from '../scene-editor/image-processing.ts'
import {
  canHaveCaption,
  CAPTION_SIZE,
  LABEL_SIZES,
  linesOf,
  MAP_HEIGHT,
  MAP_WIDTH,
  TEXT_OUTLINE,
  type MapElement,
} from './drawing.ts'
import MapDrawing, { MAP_COLORS } from './MapDrawing.svelte'

export async function drawMapImage(elements: MapElement[]): Promise<File> {
  const styles = getComputedStyle(document.documentElement)
  const canvas = document.createElement('canvas')
  canvas.width = MAP_WIDTH
  canvas.height = MAP_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new ImageProcessingError('Браузер не смог нарисовать карту.')

  const picture = new Image()
  picture.src = `data:image/svg+xml,${encodeURIComponent(renderSvg(elements, styles))}`
  try {
    await picture.decode()
  } catch {
    throw new ImageProcessingError('Браузер не смог нарисовать карту.')
  }
  context.drawImage(picture, 0, 0, MAP_WIDTH, MAP_HEIGHT)
  await drawTexts(context, elements, styles)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new ImageProcessingError('Браузер не смог нарисовать карту.')
  return prepareImage(new File([blob], 'map.png', { type: 'image/png' }), MAP_IMAGE_LIMITS)
}

function renderSvg(elements: MapElement[], styles: CSSStyleDeclaration): string {
  const target = document.createElement('div')
  const drawing = mount(MapDrawing, { target, props: { elements, withLabels: false } })
  flushSync()
  const svg = target.querySelector('svg')!
  svg.setAttribute('width', String(MAP_WIDTH))
  svg.setAttribute('height', String(MAP_HEIGHT))
  for (const name of MAP_COLORS) svg.style.setProperty(name, styles.getPropertyValue(name).trim())
  const text = new XMLSerializer().serializeToString(svg)
  void unmount(drawing)
  return text
}

async function drawTexts(context: CanvasRenderingContext2D, elements: MapElement[], styles: CSSStyleDeclaration) {
  const captions = elements.filter(canHaveCaption).map((element) => ({ ...element, size: CAPTION_SIZE }))
  const labels = elements
    .filter((element) => element.type === 'label')
    .map((element) => ({ ...element, size: LABEL_SIZES[element.size] }))
  context.fillStyle = styles.getPropertyValue('--map-label').trim()
  context.strokeStyle = styles.getPropertyValue('--map-label-outline').trim()
  context.lineJoin = 'round'
  context.textAlign = 'center'
  for (const { text, size, x, y } of [...captions, ...labels]) {
    const font = `500 ${size}px ${styles.getPropertyValue('--font-text').trim()}`
    // Without the font of the site the label is still readable
    await document.fonts.load(font, text).catch(console.error)
    context.font = font
    context.lineWidth = size * TEXT_OUTLINE
    const lines = linesOf(text, { x, y }, size)
    for (const line of lines) context.strokeText(line.line, line.x, line.y)
    for (const line of lines) context.fillText(line.line, line.x, line.y)
  }
}

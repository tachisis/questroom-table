// The drawn map as a picture for the table and «Материалы»
import { flushSync, mount, unmount } from 'svelte'
import { ImageProcessingError, MAP_IMAGE_LIMITS, prepareImage } from '../scene-editor/image-processing.ts'
import { LABEL_SIZES, MAP_HEIGHT, MAP_WIDTH, type MapElement } from './drawing.ts'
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
  await drawLabels(context, elements, styles)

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

async function drawLabels(context: CanvasRenderingContext2D, elements: MapElement[], styles: CSSStyleDeclaration) {
  const labels = elements.filter((element) => element.type === 'label')
  context.fillStyle = styles.getPropertyValue('--map-label').trim()
  context.strokeStyle = styles.getPropertyValue('--map-label-outline').trim()
  context.lineWidth = 6
  context.lineJoin = 'round'
  context.textAlign = 'center'
  for (const { text, size, x, y } of labels) {
    const font = `500 ${LABEL_SIZES[size]}px ${styles.getPropertyValue('--font-text').trim()}`
    // Without the font of the site the label is still readable
    await document.fonts.load(font, text).catch(console.error)
    context.font = font
    context.strokeText(text, x, y + LABEL_SIZES[size] * 0.35)
    context.fillText(text, x, y + LABEL_SIZES[size] * 0.35)
  }
}

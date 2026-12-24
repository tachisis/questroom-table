export interface ImageProcessingOptions {
  maxBytes: number
  maxDimension: number
}

// The limit of the bucket location-maps
export const MAP_IMAGE_LIMITS: ImageProcessingOptions = { maxBytes: 71_680, maxDimension: 1700 }

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MIN_DIMENSION = 96

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImageProcessingError'
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageProcessingError('Не удалось обработать это изображение.'))),
      type,
      quality,
    )
  })
}

// Browsers without a WebP encoder return PNG from toDataURL instead
function pickOutputType(): 'image/webp' | 'image/jpeg' {
  const probe = document.createElement('canvas')
  probe.width = 1
  probe.height = 1
  return probe.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'
}

async function encodeImage(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  const blob = await canvasToBlob(canvas, type, quality)
  if (blob.type !== type) {
    throw new ImageProcessingError('Браузер не смог сохранить изображение в поддерживаемом формате.')
  }
  return blob
}

export async function prepareImage(file: File, { maxBytes, maxDimension }: ImageProcessingOptions): Promise<File> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new ImageProcessingError('Выбери изображение JPEG, PNG или WebP.')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageProcessingError('Не удалось прочитать изображение. Выбери другой файл.')
  }

  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    let width = Math.max(1, Math.round(bitmap.width * scale))
    let height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new ImageProcessingError('Браузер не смог подготовить изображение.')
    const outputType = pickOutputType()
    // JPEG has no alpha: transparent pixels would turn black, so they get the page background
    const background =
      outputType === 'image/jpeg' ? getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() : ''

    while (true) {
      canvas.width = width
      canvas.height = height
      context.clearRect(0, 0, width, height)
      if (background) {
        context.fillStyle = background
        context.fillRect(0, 0, width, height)
      }
      context.drawImage(bitmap, 0, 0, width, height)

      for (const quality of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34]) {
        const blob = await encodeImage(canvas, outputType, quality)
        if (blob.size <= maxBytes) {
          const extension = blob.type === 'image/webp' ? 'webp' : 'jpg'
          const name = file.name.replace(/\.[^.]+$/, '') || 'image'
          return new File([blob], `${name}.${extension}`, {
            type: blob.type,
            lastModified: Date.now(),
          })
        }
      }

      if (Math.max(width, height) <= MIN_DIMENSION) break
      width = Math.max(1, Math.floor(width * 0.82))
      height = Math.max(1, Math.floor(height * 0.82))
    }
  } finally {
    bitmap.close()
  }

  throw new ImageProcessingError('Не удалось уменьшить изображение до допустимого размера. Выбери файл поменьше.')
}

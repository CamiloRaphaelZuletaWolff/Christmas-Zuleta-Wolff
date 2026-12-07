/**
 * Las fotos de un teléfono pesan 3–8 MB. Las reducimos a ~1600 px en JPEG
 * antes de subirlas: carga más rápido con datos móviles y ocupa menos espacio.
 * Si el navegador no puede leer el formato (p. ej. HEIC en Android), se sube el original.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality))
    if (!blob) return file
    return blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

/** Saca el primer enlace de un texto pegado ("Mira esto https://…") y le añade https:// si falta. */
export function normalizeLink(raw: string): string {
  const text = raw.trim()
  if (!text) return ''
  const found = text.match(/https?:\/\/[^\s]+/i)
  if (found) return found[0]
  const bare = text.match(/(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?/i)
  if (bare) return `https://${bare[0]}`
  return text
}

export function prettyHost(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '')
  } catch {
    return link
  }
}

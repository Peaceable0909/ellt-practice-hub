// Photos of handwriting, made ready to send for AI feedback.
//
// A phone photo is often 3 to 8 MB. That is more than the feedback service takes (api/feedback.js refuses an image
// over 5,000,000 characters once it is encoded) and it is slow to send on mobile data. So every photo is redrawn in
// the browser as a smaller JPEG before it leaves the phone. Redrawing also drops the hidden details that phones put
// inside a photo, such as where it was taken. The original file is never sent: a photo that cannot be redrawn is left
// out, and the student is told.

// Keep these in step with MAX_IMAGES and MAX_IMAGE_B64 in api/feedback.js (tests/feedback-client.test.mjs checks them).
export const MAX_PAGES = 3
export const MAX_BASE64 = 4_500_000

// Longest side in pixels and JPEG quality, from the best looking to the smallest.
const STEPS = [[2048, 0.85], [1600, 0.75], [1200, 0.65]]

/** The size to draw a picture at so that its longest side is at most maxEdge. It is never made bigger. */
export function fitWithin(width, height, maxEdge) {
  const w = Math.max(1, Math.round(Number(width)) || 1)
  const h = Math.max(1, Math.round(Number(height)) || 1)
  const longest = Math.max(w, h)
  if (longest <= maxEdge) return { width: w, height: h }
  const k = maxEdge / longest
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(reader.error || new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

/** Open a picture file. Rejects when the browser cannot read it. */
async function open(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch { /* some browsers cannot open a file this way: try an <img> */ }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  try {
    img.src = url
    await img.decode()
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) }
}

async function draw(picture, maxEdge, quality) {
  const { width, height } = fitWithin(picture.width, picture.height, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // a see-through PNG would otherwise turn black as a JPEG
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(picture.source, 0, 0, width, height)
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('could not encode')
  return blobToBase64(blob)
}

/** A photo as { base64, mimeType }, small enough for the feedback service. Rejects if it cannot be made so. */
export async function prepareImage(file) {
  const picture = await open(file)
  try {
    for (const [maxEdge, quality] of STEPS) {
      const base64 = await draw(picture, maxEdge, quality)
      if (base64.length <= MAX_BASE64) return { base64, mimeType: 'image/jpeg' }
    }
    throw new Error('still too big')
  } finally {
    picture.release()
  }
}

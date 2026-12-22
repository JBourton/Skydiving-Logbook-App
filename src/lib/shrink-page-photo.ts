import { logbookPagePhotoSettings, shrunkPhotoSize } from '~/domain/logbook-page'

// shrinks a page photo in the browser before it's sent (ADR 0005). Phones take photos of 3 to 8 MB &
// a server action takes 1 MB, so this isn't only about speed: it's what lets a photo through at all.
// It runs in the browser only, since it draws the photo onto a canvas.

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, logbookPagePhotoSettings.contentType, quality))
}

/** The photo as a JPEG no bigger than the server takes, or a rejection when the browser can't open it. */
export async function shrinkPagePhoto(photo: Blob): Promise<Blob> {
  // from-image turns a phone photo the right way up, from what the camera noted when it took it
  const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
  const { width, height } = shrunkPhotoSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('this browser has no 2d canvas to shrink the photo on')
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  for (const quality of logbookPagePhotoSettings.jpegQualities) {
    const jpeg = await canvasToJpeg(canvas, quality)
    if (jpeg && jpeg.size <= logbookPagePhotoSettings.maxBytes) return jpeg
  }
  throw new Error('the photo is still too big at the lowest quality tried')
}

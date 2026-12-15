// Photo mode's helpers: naming the picture, turning what the canvas drew
// into a file, and handing that file to the player. Nothing here needs the
// internet, so photos work offline too.

// A file name with the date and time, so photos sort in the order they were
// taken: hearthvale-2026-12-14-2105.png (the player's own clock).
export function photoFileName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `hearthvale-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}.png`
}

// A picture from canvas.toDataURL (text like "data:image/png;base64,iVBOR…")
// as a Blob, the browser's name for a file's contents. It's done at once, on
// purpose: canvas.toBlob would hand the picture back a moment later, and a
// phone only opens its share sheet while the tap that asked for it is fresh.
export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, base64] = dataUrl.split(',')
  const type = /^data:([^;,]+)/.exec(head)?.[1] ?? 'application/octet-stream'
  const text = atob(base64) // base64 → one character per byte
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return new Blob([bytes], { type })
}

// How to hand a photo over. A phone (a finger, no mouse) gets the share
// sheet, where the player can save it to their photos or send it on; a
// computer downloads the file, even if its browser could share, because a
// file in Downloads is what people expect there.
export function photoDelivery(device: { coarsePointer: boolean; canShareFiles: boolean }): 'share' | 'download' {
  return device.coarsePointer && device.canShareFiles ? 'share' : 'download'
}

// Give the player their photo: the share sheet on a phone, a download
// otherwise (or if sharing fails). Says what happened, so the game can say
// "Saved" after a download; the share sheet speaks for itself.
export async function deliverPhoto(blob: Blob, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type })
  const way = photoDelivery({
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    canShareFiles: typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }),
  })
  if (way === 'share') {
    try {
      // Called before anything is awaited, while the tap is still fresh.
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (err) {
      // Closing the share sheet isn't a failure: the player changed their mind.
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled'
      // Anything else (sharing turned off, say): download it instead.
    }
  }
  // A download: a link to the file, clicked for the player, then tidied away.
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000) // give the download time to start
  return 'downloaded'
}

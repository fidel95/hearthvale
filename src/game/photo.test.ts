import { afterEach, describe, expect, it, vi } from 'vitest'
import { dataUrlToBlob, deliverPhoto, photoDelivery, photoFileName } from './photo'

// The smallest PNG there is (1 × 1 pixel), as canvas.toDataURL would give it.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('photo mode helpers', () => {
  it('names a photo by the date and time, so photos sort in the order they were taken', () => {
    expect(photoFileName(new Date(2026, 11, 14, 21, 5))).toBe('hearthvale-2026-12-14-2105.png')
    expect(photoFileName(new Date(2027, 0, 2, 7, 30))).toBe('hearthvale-2027-01-02-0730.png')
  })

  it("turns the canvas's picture into a PNG file's bytes", async () => {
    const blob = dataUrlToBlob(PNG)
    expect(blob.type).toBe('image/png')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(bytes.length).toBe(atob(PNG.split(',')[1]).length)
    // Every PNG file starts with the same eight bytes: \x89 P N G \r \n \x1a \n.
    expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  })

  it('shares on a phone that can share files, and downloads everywhere else', () => {
    expect(photoDelivery({ coarsePointer: true, canShareFiles: true })).toBe('share')
    expect(photoDelivery({ coarsePointer: true, canShareFiles: false })).toBe('download') // an older phone
    expect(photoDelivery({ coarsePointer: false, canShareFiles: true })).toBe('download') // a computer that could share
    expect(photoDelivery({ coarsePointer: false, canShareFiles: false })).toBe('download')
  })
})

// deliverPhoto, with the browser's pieces stood in for (tests run without a browser).
describe('deliverPhoto', () => {
  afterEach(() => vi.unstubAllGlobals())

  // A phone or a computer, and a stand-in document that records a download.
  function device(phone: boolean, share: (data: { files: File[] }) => Promise<void>) {
    const downloads: string[] = []
    vi.stubGlobal('matchMedia', () => ({ matches: phone }))
    vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn(share) })
    vi.stubGlobal('document', {
      createElement: () => {
        const link = { href: '', download: '', click: () => downloads.push(link.download), remove: () => {} }
        return link
      },
      body: { append: () => {} },
    })
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:photo', revokeObjectURL: () => {} })
    return { downloads, share: (navigator as unknown as { share: ReturnType<typeof vi.fn> }).share }
  }

  it('opens the share sheet on a phone, with the photo as a file', async () => {
    const phone = device(true, async () => {})
    expect(await deliverPhoto(dataUrlToBlob(PNG), 'hearthvale-test.png')).toBe('shared')
    const files = phone.share.mock.calls[0][0].files as File[]
    expect(files[0].name).toBe('hearthvale-test.png')
    expect(files[0].type).toBe('image/png')
    expect(phone.downloads).toEqual([])
  })

  it('takes closing the share sheet as a change of mind, not a failure', async () => {
    const phone = device(true, async () => {
      throw Object.assign(new Error('closed'), { name: 'AbortError' })
    })
    expect(await deliverPhoto(dataUrlToBlob(PNG), 'a.png')).toBe('cancelled')
    expect(phone.downloads).toEqual([])
  })

  it('downloads instead if the phone refuses to share', async () => {
    const phone = device(true, async () => {
      throw Object.assign(new Error('not allowed'), { name: 'NotAllowedError' })
    })
    expect(await deliverPhoto(dataUrlToBlob(PNG), 'b.png')).toBe('downloaded')
    expect(phone.downloads).toEqual(['b.png'])
  })

  it('downloads on a computer, without asking to share', async () => {
    const computer = device(false, async () => {})
    expect(await deliverPhoto(dataUrlToBlob(PNG), 'c.png')).toBe('downloaded')
    expect(computer.share).not.toHaveBeenCalled()
    expect(computer.downloads).toEqual(['c.png'])
  })
})

import { describe, expect, it, vi } from 'vitest'
import { playWithSound, setSound } from './videoSound'

const fakeVideo = (play: () => Promise<void>) => ({ volume: 1, muted: true, play: vi.fn(play) }) as unknown as HTMLVideoElement

describe('video sound', () => {
  it('plays at the chosen volume', async () => {
    const v = fakeVideo(async () => undefined)
    await playWithSound(v, 40)
    expect(v.volume).toBe(0.4)
    expect(v.muted).toBe(false)
  })

  it('plays muted at 0', async () => {
    const v = fakeVideo(async () => undefined)
    await playWithSound(v, 0)
    expect(v.muted).toBe(true)
  })

  it('falls back to muted when the browser blocks autoplay with sound', async () => {
    let calls = 0
    const v = fakeVideo(async () => {
      calls++
      if (calls === 1) throw new DOMException('not allowed', 'NotAllowedError')
    })
    await playWithSound(v, 70)
    expect(v.play).toHaveBeenCalledTimes(2)
    expect(v.muted).toBe(true)
  })

  it('keeps volumes in range', () => {
    const v = fakeVideo(async () => undefined)
    setSound(v, 140)
    expect(v.volume).toBe(1)
    setSound(v, -5)
    expect(v.muted).toBe(true)
  })
})

/**
 * Plays a video at `volume` (0–100). At 0 it plays muted. Browsers (and the wall tablet's
 * kiosk browser, unless its "Autoplay audio" setting is on) may refuse to start a video with
 * sound before the screen has been touched; then it plays muted rather than not at all.
 */
export function playWithSound(el: HTMLVideoElement, volume: number): Promise<void> {
  setSound(el, volume)
  return Promise.resolve(el.play()).catch(() => {
    if (el.muted) return
    el.muted = true
    return Promise.resolve(el.play()).catch(() => undefined)
  })
}

/** Sets a video's volume (0–100) without playing it; 0 mutes it. */
export function setSound(el: HTMLVideoElement, volume: number) {
  const v = Math.max(0, Math.min(100, Math.round(volume)))
  el.volume = v / 100
  el.muted = v === 0
}

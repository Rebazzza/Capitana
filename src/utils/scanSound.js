export function playScanBeep(tone = 'ok') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = tone === 'error' ? 'sawtooth' : 'sine'
    osc.frequency.setValueAtTime(tone === 'error' ? 320 : 1046.5, ctx.currentTime)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + (tone === 'error' ? 0.22 : 0.12)
    )
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + (tone === 'error' ? 0.23 : 0.13))
    osc.onended = () => ctx.close().catch(() => {})
  } catch {
    // Audio feedback is optional
  }
}

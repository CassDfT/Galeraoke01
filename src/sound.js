let ctx
function audio() {
  const A = window.AudioContext || window.webkitAudioContext
  if (!A) return null
  if (!ctx) ctx = new A()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}
// O navegador só libera som depois do primeiro toque na página.
if (typeof document !== 'undefined') document.addEventListener('pointerdown', audio, { once: true })

function notes(list) {
  const a = audio()
  if (!a || a.state !== 'running') return
  for (const [freq, at, len] of list) {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at
    o.type = 'triangle'
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.35, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t + len)
    o.connect(g).connect(a.destination)
    o.start(t)
    o.stop(t + len)
  }
}
export const jingle = () => notes([[523, 0, 0.25], [659, 0.15, 0.25], [784, 0.3, 0.25], [1047, 0.45, 0.7], [784, 0.75, 0.2], [1047, 0.9, 0.9]])
export const ding = () => notes([[880, 0, 0.3], [1175, 0.15, 0.5]])
export const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p) } catch (e) { /* sem vibração */ } }

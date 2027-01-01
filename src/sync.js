// Mantém o vídeo mudo do cantor junto com o palco.
// O palco publica "estou no segundo t, na hora h"; o celular calcula onde deveria estar e corrige.

/**
 * getCurrentTime() do YouTube chega atrasado e em degraus. Um valor velho só erra para menos,
 * então a melhor estimativa é o maior valor projetado entre as amostras recentes.
 */
export class PositionEstimator {
  constructor(windowMs = 1500) { this.windowMs = windowMs; this.samples = [] }
  reset() { this.samples = [] }
  add(pos, nowMs) {
    this.samples.push([pos, nowMs])
    while (this.samples.length && nowMs - this.samples[0][1] > this.windowMs) this.samples.shift()
  }
  get ready() {
    const s = this.samples
    return s.length > 2 && s[s.length - 1][1] - s[0][1] >= 600
  }
  at(nowMs) {
    let best = -Infinity
    for (const [p, t] of this.samples) best = Math.max(best, p + (nowMs - t) / 1000)
    return best
  }
}

export const SEEK_OVER = 1.2 // acima disso, pula
export const NUDGE_OVER = 0.12 // acima disso, acelera ou freia
const STEP = 0.25

export class Follower {
  /** player: interface de player.js; now(): relógio do servidor em ms */
  constructor(player, now) {
    this.player = player
    this.now = now
    this.est = new PositionEstimator()
    this.lead = 0.4 // quanto o pulo demora; aprende a cada pulo
    this.nudgeUntil = 0
    this.quietUntil = 0
    this.justSought = false
    this.drift = null
  }

  target(playback, delayMs) {
    const run = playback.state === 'playing' ? (this.now() - playback.at) / 1000 : 0
    return Math.max(0, playback.t + run - (delayMs || 0) / 1000)
  }

  settle(ms) { this.est.reset(); this.quietUntil = this.now() + ms }

  jump(to) {
    this.player.seek(Math.max(0, to + this.lead))
    this.justSought = true
    this.settle(800)
  }

  /** Chamar a cada ~250 ms. */
  tick(playback, delayMs) {
    const now = this.now()
    const p = this.player
    const state = p.state()
    if (!playback) return
    const target = this.target(playback, delayMs)

    if (playback.state !== 'playing') {
      if (this.nudgeUntil) { p.rate(1); this.nudgeUntil = 0 }
      this.est.reset()
      if (state === 'playing') p.pause()
      return
    }
    if (state !== 'playing') {
      this.est.reset()
      if (state !== 'buffering' && now >= this.quietUntil) { p.play(); this.quietUntil = now + 1500 }
      return
    }
    if (this.nudgeUntil) {
      if (now < this.nudgeUntil) return
      p.rate(1)
      this.nudgeUntil = 0
      this.settle(300)
      return
    }
    if (now < this.quietUntil) return
    this.est.add(p.time(), now)
    if (!this.est.ready) return

    const d = target - this.est.at(now) // positivo: a letra está atrasada
    this.drift = d
    if (this.justSought) {
      this.justSought = false
      if (Math.abs(d) < 4) this.lead = Math.min(3, Math.max(0, this.lead + d * 0.7))
    }
    const size = Math.abs(d)
    const want = d > 0 ? 1 + STEP : 1 - STEP
    const canNudge = p.rates().indexOf(want) >= 0
    if (size > SEEK_OVER || (!canNudge && size > 0.4)) this.jump(target)
    else if (size > NUDGE_OVER && canNudge) {
      p.rate(want)
      this.nudgeUntil = now + (size / STEP) * 1000
    }
  }
}

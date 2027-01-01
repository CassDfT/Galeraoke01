// O aparelho do palco é o único que avança a festa: chama, toca, encerra e calcula a nota.
import { CALL_MS, SCORE_MS, OFFER_MS, entries, fairQueue, scoreSong } from './logic.js'
import { PositionEstimator } from './sync.js'

/** Oferta recusada ou vencida: a música volta para quem indicou. */
export const returnSong = (why) => (s) =>
  s && s.status === 'offered' ? Object.assign({}, s, { status: 'queued', singer: s.by, returned: why }) : undefined

export class Engine {
  constructor(room, player, clientId) {
    this.room = room
    this.player = player
    this.clientId = clientId
    this.state = null
    this.est = new PositionEstimator()
    this.sent = { at: 0, state: '' }
    this.loaded = null
    this.blocked = false
    this.handled = {}
    this.unsub = room.sub((s) => { this.state = s; this.commands() })
    this.timer = setInterval(() => this.tick(), 250)
  }

  destroy() { this.unsub(); clearInterval(this.timer); this.player.stop() }

  get mine() {
    const s = this.state
    return !!(s && s.meta && !s.meta.endedAt && s.stage && s.stage.uid === this.room.uid && s.stage.client === this.clientId)
  }

  tick() {
    if (!this.mine) { if (this.loaded) { this.player.stop(); this.loaded = null } return }
    const now = this.room.now()
    const s = this.state
    for (const o of entries(s.songs))
      if (o.status === 'offered' && now - o.addedAt > OFFER_MS + 1500) this.room.tx('songs/' + o.id, returnSong('timeout'))

    const n = s.now
    if (!n) {
      const head = fairQueue(s.songs)[0]
      if (head) this.call(head, now)
      return
    }
    if (n.phase === 'call') {
      if (this.loaded !== 'cue:' + n.songId) { this.loaded = 'cue:' + n.songId; this.player.cue(s.songs[n.songId].videoId) }
      if (!n.hold && now >= n.endsAt) this.start(n)
    } else if (n.phase === 'play') this.playing(n, now)
    else if (n.phase === 'score' && now >= n.endsAt) this.room.update({ now: null, playback: null })
  }

  call(song, now) {
    this.room.update({
      now: { songId: song.id, singer: song.singer, phase: 'call', endsAt: now + CALL_MS },
      playback: null,
      ['songs/' + song.id + '/status']: 'playing',
    })
  }

  start(n) {
    this.room.update({ now: { songId: n.songId, singer: n.singer, phase: 'play', startedAt: this.room.now() } })
  }

  playing(n, now) {
    const p = this.player
    if (this.loaded !== n.songId) {
      // tela recarregada no meio da música: continua de onde parou
      const pb = this.state.playback
      this.loaded = n.songId
      this.loadedAt = now
      this.blocked = false
      this.est.reset()
      p.load(this.state.songs[n.songId].videoId, pb && pb.t > 3 ? pb.t : 0)
      return
    }
    const st = p.state()
    if (st === 'playing') { this.est.add(p.time(), now); this.blocked = false } else this.est.reset()
    if (st === 'idle' && now - this.loadedAt > 6000) this.blocked = true // navegador não deixou começar sozinho
    const state = st === 'playing' ? 'playing' : this.blocked ? 'blocked' : st === 'paused' ? 'paused' : 'buffering'
    if (state === 'playing' && !this.est.ready) return
    const changed = state !== this.sent.state || this.sent.song !== n.songId
    if (changed || (state === 'playing' && now - this.sent.at > 2000)) {
      this.sent = { at: now, state, song: n.songId }
      const t = state === 'playing' ? this.est.at(now) : p.time()
      this.room.update({ playback: { state, t: Math.round(t * 1000) / 1000, at: Math.round(now), dur: Math.round(p.duration()) } })
    }
  }

  commands() {
    if (!this.mine) return
    const n = this.state.now
    for (const c of entries(this.state.cmd)) {
      if (this.handled[c.id]) continue
      this.handled[c.id] = true
      this.room.update({ ['cmd/' + c.id]: null })
      if (!n || c.songId !== n.songId) continue
      if (n.phase === 'call') {
        if (c.type === 'go') this.start(n)
        if (c.type === 'hold') this.room.update({ 'now/hold': true })
        if (c.type === 'skip') this.finish('skipped')
      } else if (n.phase === 'play') {
        if (c.type === 'pause') this.player.pause()
        if (c.type === 'resume') this.player.play()
        if (c.type === 'skip') this.finish('done')
      } else if (c.type === 'skip') this.room.update({ now: null, playback: null })
    }
  }

  onEnded() { const n = this.state && this.state.now; if (this.mine && n && n.phase === 'play' && this.loaded === n.songId) this.finish('done') }
  onError(why) {
    const n = this.state && this.state.now
    if (!this.mine || !n || n.phase === 'score') return
    this.finish('failed', why)
  }
  onBlocked() { this.blocked = true }

  finish(status, why) {
    const s = this.state
    const n = s.now
    const now = this.room.now()
    this.player.stop()
    this.loaded = null
    const up = { playback: null, ['songs/' + n.songId + '/status']: status, ['songs/' + n.songId + '/endedAt']: now }
    if (why) up['songs/' + n.songId + '/why'] = why
    if (status === 'done') {
      const audience = Object.keys(s.people || {}).filter((u) => u !== n.singer && s.people[u].online).length
      const result = scoreSong((s.votes || {})[n.songId], audience)
      up['songs/' + n.songId + '/result'] = result
      up.now = { songId: n.songId, singer: n.singer, phase: 'score', endsAt: now + SCORE_MS }
    } else up.now = null
    this.room.update(up)
  }
}

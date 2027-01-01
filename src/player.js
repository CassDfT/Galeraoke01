// Dois players com a mesma interface: o oficial do YouTube e um de mentira para demonstração e testes.
// Interface: cue(id) load(id, start) play() pause() stop() seek(s) rate(r) rates() time() duration() state() destroy()
// Eventos: onEnded(), onError(motivo), onBlocked()

let apiPromise
function loadApi() {
  if (!apiPromise) apiPromise = new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) return resolve(window.YT)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { apiPromise = null; reject(new Error('offline')) }
    document.head.appendChild(s)
  })
  return apiPromise
}

const STATES = { '-1': 'idle', 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'idle' }

export function createYouTubePlayer(el, { muted = false, onEnded, onError, onBlocked } = {}) {
  let yt = null
  let ready = false
  let dead = false
  const waiting = []
  const run = (fn) => { if (ready) fn(); else waiting.push(fn) }
  const host = document.createElement('div')
  el.appendChild(host)
  // sem internet, insiste: a fila espera em vez de ser descartada
  const boot = () => { if (!dead) loadApi().then(start, () => setTimeout(boot, 5000)) }
  const start = (YT) => {
    if (dead) return
    yt = new YT.Player(host, {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, mute: muted ? 1 : 0, origin: location.origin },
      events: {
        onReady() { if (dead) return; ready = true; if (muted) yt.mute(); waiting.splice(0).forEach((f) => f()) },
        onStateChange(e) { if (e.data === 0 && onEnded) onEnded() },
        onError(e) {
          const c = e.data
          if (onError) onError(c === 101 || c === 150 ? 'blocked' : c === 100 ? 'missing' : 'error')
        },
        onAutoplayBlocked() { if (onBlocked) onBlocked() },
      },
    })
  }
  boot()
  const get = (name, dflt) => { try { const v = ready && yt[name] ? yt[name]() : dflt; return v == null ? dflt : v } catch (e) { return dflt } }
  return {
    cue: (id) => run(() => yt.cueVideoById(id)),
    load: (id, start = 0) => run(() => yt.loadVideoById(id, start)),
    play: () => run(() => yt.playVideo()),
    pause: () => run(() => yt.pauseVideo()),
    stop: () => run(() => yt.stopVideo()),
    seek: (s) => run(() => yt.seekTo(s, true)),
    rate: (r) => run(() => yt.setPlaybackRate(r)),
    rates: () => get('getAvailablePlaybackRates', [1]),
    time: () => get('getCurrentTime', 0),
    duration: () => get('getDuration', 0),
    state: () => STATES[get('getPlayerState', -1)] || 'idle',
    destroy() { dead = true; try { if (yt) yt.destroy() } catch (e) { /* já saiu da tela */ } el.innerHTML = '' },
  }
}

const LINES = [
  'Aqui aparece a letra da música',
  'igualzinha à do vídeo de karaokê',
  'quem canta olha o próprio celular',
  'e a galera manda emoji sem parar',
  'se desafinar ninguém vai reparar',
  'o importante é o refrão gritar',
]

/** Simula atrasos reais: demora para começar e pular, e relógio que anda em degraus. */
export function createFakePlayer(el, { muted = false, onEnded, clock = () => Date.now(), length = 40, startLag = 350, seekLag = 500, step = 250, visual = true } = {}) {
  let st = 'idle', base = 0, since = 0, r = 1, until = 0, ended = false
  const pos = () => (st === 'playing' ? Math.min(length, base + (Math.max(0, clock() - Math.max(since, until)) / 1000) * r) : base)
  const mark = () => { base = pos(); since = clock() }
  const begin = (lag) => { st = 'playing'; since = clock(); until = since + lag }
  let timer = null
  if (visual && el) {
    el.innerHTML = '<div class="fake"><div class="fake-lines"></div></div>'
    const box = el.querySelector('.fake-lines')
    timer = setInterval(() => {
      const t = pos()
      if (st === 'playing' && t >= length && !ended) { ended = true; base = length; st = 'ended'; if (onEnded) onEnded() }
      const k = Math.floor(t / 4)
      const f = Math.round(((t % 4) / 4) * 100)
      const a = LINES[k % LINES.length], b = LINES[(k + 1) % LINES.length]
      box.innerHTML = `<p class="fill" style="--f:${f}%">${a}</p><p>${b}</p>`
    }, 100)
  }
  return {
    cue() { st = 'idle'; base = 0; ended = false },
    load(id, start = 0) { base = start; ended = false; r = 1; begin(startLag) },
    play() { if (st !== 'playing') begin(startLag) },
    pause() { mark(); st = 'paused' },
    stop() { st = 'idle'; base = 0 },
    seek(s) { base = s; since = clock(); until = since + seekLag },
    rate(x) { mark(); r = x },
    rates: () => [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
    time: () => { const t = pos(); return st === 'playing' ? Math.floor(t / (step / 1000)) * (step / 1000) : t },
    real: pos,
    duration: () => length,
    state: () => (st === 'playing' && clock() < until ? 'buffering' : st),
    muted,
    destroy() { clearInterval(timer); if (el) el.innerHTML = '' },
  }
}

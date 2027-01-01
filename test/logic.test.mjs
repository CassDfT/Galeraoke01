import test from 'node:test'
import assert from 'node:assert/strict'
import { parseYouTube, fairQueue, scoreSong, nightSummary } from '../src/logic.js'
import { Follower } from '../src/sync.js'
import { createFakePlayer } from '../src/player.js'

test('reconhece os links do YouTube', () => {
  const id = 'abcDEF12_-3'
  for (const u of [
    `https://www.youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?app=desktop&v=${id}&t=3`, `https://youtu.be/${id}?si=xyz`,
    `https://youtube.com/shorts/${id}`, `Olha essa https://music.youtube.com/watch?v=${id}&list=1`, `https://www.youtube.com/embed/${id}`,
  ]) assert.equal(parseYouTube(u), id, u)
  for (const u of ['', 'evidências karaokê', 'https://vimeo.com/123', 'https://youtu.be/curto']) assert.equal(parseYouTube(u), null)
})

const q = (singer, addedAt, x = {}) => ({ singer, by: singer, addedAt, status: 'queued', videoId: 'v', title: singer + addedAt, ...x })
const order = (songs) => fairQueue(songs).map((s) => s.id).join(' ')

test('fila justa reveza e respeita quem acabou de cantar', () => {
  assert.equal(order({ a1: q('a', 1), a2: q('a', 2), a3: q('a', 3), b1: q('b', 4), c1: q('c', 5) }), 'a1 b1 c1 a2 a3')
  assert.equal(order({ x: q('a', 0, { status: 'done', endedAt: 10 }), a2: q('a', 2), b1: q('b', 9) }), 'b1 a2')
  assert.equal(order({ x: q('b', 0, { status: 'playing' }), b2: q('b', 1), a: q('a', 9) }), 'a b2')
  // quem chega tarde com várias músicas não monopoliza
  assert.equal(order({ x: q('a', 0, { status: 'done', endedAt: 10 }), y: q('b', 0, { status: 'done', endedAt: 20 }), a1: q('a', 1), b1: q('b', 2), c1: q('c', 30), c2: q('c', 31), c3: q('c', 32) }), 'c1 a1 b1 c2 c3')
  assert.equal(order({ o: q('a', 1, { status: 'offered' }) }), '')
})

test('nota: cada pessoa vale o mesmo e participação dá bônus', () => {
  assert.equal(scoreSong({ a: { fogo: 10 }, b: { fogo: 1 } }, 2).score, 100)
  assert.equal(scoreSong({ a: { fogo: 10 } }, 2).score, 95)
  assert.equal(scoreSong({ a: { fogo: 10 }, b: { tomate: 1 } }, 2).score, 64)
  assert.equal(scoreSong({}, 5).score, null)
})

test('resumo da noite', () => {
  const r = (score) => ({ score })
  const s = nightSummary({
    people: { a: { name: 'Ana' }, b: { name: 'Beto' } },
    songs: {
      1: { status: 'done', singer: 'a', videoId: 'x', title: 'X', endedAt: 1, result: r(90) },
      2: { status: 'done', singer: 'b', videoId: 'x', title: 'X', endedAt: 2, result: r(70) },
      3: { status: 'done', singer: 'b', videoId: 'y', title: 'Y', endedAt: 3, result: r(95) },
      4: { status: 'failed', singer: 'b', videoId: 'y', title: 'Y', endedAt: 3 },
    },
    votes: { 1: { b: { fogo: 3 } }, 2: { a: { riso: 5 } } },
  })
  assert.equal(s.mvp.who.name, 'Ana')
  assert.deepEqual(s.topSong, { title: 'X', times: 2 })
  assert.deepEqual([s.topFan.who.name, s.topFan.emojis], ['Ana', 5])
  assert.equal(s.best.score, 95)
  assert.equal(nightSummary({}).mvp, null)
})

// Simulação com relógio virtual: palco, rede e celular do cantor com atrasos diferentes.
function simulate({ delay = 0, clockError = 0, seekLag = 500, net = () => 80, pauseAt, seconds = 60, rates }) {
  let t = 1e6
  const clock = () => t
  const stage = createFakePlayer(null, { clock, visual: false, length: 999, startLag: 300 })
  const phone = createFakePlayer(null, { clock, visual: false, length: 999, startLag: 1700, seekLag, step: 250 })
  if (rates) phone.rates = () => rates
  const f = new Follower(phone, () => t + clockError)
  stage.load('x')
  let pb = null
  const inbox = []
  const errs = []
  let seeks = 0
  const seek = phone.seek
  phone.seek = (s) => { seeks++; seek(s) }
  for (let i = 0; i < seconds * 20; i++) {
    t += 50
    const s = (i * 50) / 1000
    if (pauseAt && s === pauseAt) { stage.pause(); inbox.push([t + net(), { state: 'paused', t: stage.real(), at: t }]) }
    if (pauseAt && s === pauseAt + 5) stage.play()
    if (i % 40 === 10 && stage.state() === 'playing') inbox.push([t + net(), { state: 'playing', t: stage.real(), at: t }])
    while (inbox.length && inbox[0][0] <= t) { const m = inbox.shift()[1]; if (!pb) phone.load('x', f.target(m, delay)); pb = m }
    if (pb && i % 5 === 0) f.tick(pb, delay)
    if (s > seconds - 20) errs.push(Math.abs(stage.real() - delay / 1000 - phone.real()))
  }
  return { worst: Math.max(...errs), seeks }
}

test('a letra do cantor acompanha o palco', () => {
  for (const c of [
    {}, { delay: 250 }, { delay: 600, seekLag: 1500 }, { net: () => 50 + Math.random() * 400 },
    { clockError: 60 }, { pauseAt: 25 }, { delay: 300, pauseAt: 30, seekLag: 1200 },
  ]) {
    const r = simulate(c)
    assert.ok(r.worst < 0.3, JSON.stringify([c, r]))
    assert.ok(r.seeks <= 5, JSON.stringify([c, r]))
  }
  assert.ok(simulate({ rates: [1] }).worst < 0.5)
})

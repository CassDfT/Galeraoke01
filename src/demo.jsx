// Demonstração: a festa inteira numa página só, sem internet, com player simulado.
import { h, render } from 'preact'
import { useState, useMemo, useEffect } from 'preact/hooks'
import './style.css'
import './demo.css'
import { App } from './ui.jsx'
import { MemoryStore } from './db-memory.js'
import { createFakePlayer } from './player.js'
import { EMOJIS, voteTotal, MAX_VOTES } from './logic.js'

const CODE = 'FESTA'
const CATALOG = ['Refrão da Madrugada', 'Saudade no Modão', 'Pagode da Laje', 'Rock da Cozinha', 'Balada do Tio', 'Forró do Portão']
  .map((title, i) => ({ title, videoId: 'demo000000' + i }))
const CAST = { ana: { name: 'Ana', color: '#FFD21F', avatar: '🦜' }, beto: { name: 'Beto', color: '#5FE3D0', avatar: '🐸' }, cida: { name: 'Cida', color: '#FF8FC7', avatar: '🦊' } }

const store = new MemoryStore()
const t0 = Date.now()
const people = {}
for (const k of Object.keys(CAST)) people[k] = { ...CAST[k], joinedAt: t0, online: true }
const song = (i, singer, at) => ({ ...CATALOG[i], by: singer, singer, status: 'queued', addedAt: t0 + at })
store.write(CODE, {
  meta: { host: 'ana', createdAt: t0 }, people, stage: { uid: 'tv', client: 'tv', online: true },
  songs: { s1: song(0, 'beto', 1), s2: song(1, 'cida', 2), s3: song(2, 'ana', 3) },
})
const mem = () => { const m = {}; return { get: (k) => m[k], set: (k, v) => { m[k] = v } } }
const appFor = (uid) => ({
  client: store.client(uid), clientId: uid, saved: mem(), pending: { current: '' }, catalog: CATALOG,
  linkFor: (c) => 'https://exemplo.com/?sala=' + c,
  makePlayer: (el, o) => createFakePlayer(el, { ...o, length: 30 }),
})

/** Os outros convidados da demonstração mandam emojis sozinhos. */
function useCrowd(active) {
  useEffect(() => {
    const t = setInterval(() => {
      const s = store.read(CODE)
      if (!s.now || s.now.phase !== 'play' || s.meta.endedAt) return
      for (const uid of Object.keys(CAST)) {
        if (uid === s.now.singer || uid === active || Math.random() > 0.35) continue
        const v = ((s.votes || {})[s.now.songId] || {})[uid]
        if (voteTotal(v) >= MAX_VOTES - 2) continue
        const e = EMOJIS[Math.floor(Math.random() * Math.random() * EMOJIS.length)]
        const nv = {}
        for (const x of EMOJIS) nv[x.id] = ((v && v[x.id]) || 0) + (x === e ? 1 : 0)
        store.client(uid).room(CODE).update({ [`votes/${s.now.songId}/${uid}`]: nv })
      }
    }, 900)
    return () => clearInterval(t)
  }, [active])
}

const SCREENS = [['tv', 'TV'], ['ana', 'Ana (host)'], ['beto', 'Beto'], ['cida', 'Cida']]
function Demo() {
  const [on, setOn] = useState('beto')
  const apps = useMemo(() => SCREENS.map(([k]) => appFor(k)), [])
  useCrowd(on)
  return (
    <div class="demo" data-on={on}>
      <p class="demo-note">Demonstração com vídeo simulado. Troque de aparelho para ver a mesma festa de cada lugar.</p>
      <nav>{SCREENS.slice(1).map(([k, label]) => <button key={k} class={on === k ? 'on' : ''} aria-pressed={on === k} onClick={() => setOn(k)}>{label}</button>)}</nav>
      {SCREENS.map(([k, label], i) => (
        <section key={k} class={`device ${k === 'tv' ? 'is-tv' : 'is-phone'} ${on === k ? 'shown' : ''}`} aria-label={label}>
          <App app={apps[i]} start={{ code: CODE, tv: k === 'tv' }} />
        </section>
      ))}
    </div>
  )
}
render(<Demo />, document.getElementById('root'))

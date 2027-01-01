import { h, Fragment } from 'preact'
import { useState, useEffect, useRef, useMemo } from 'preact/hooks'
import qrcode from 'qrcode-generator'
import { EMOJIS, COLORS, AVATARS, MAX_VOTES, OFFER_MS, CALL_MS, newCode, cleanCode, parseYouTube, entries, fairQueue, voteTotal, nightSummary, scoreSong, showScore, cheer, MOTIVA, CELEBRA, pick } from './logic.js'
import { Engine, returnSong } from './engine.js'
import { Follower } from './sync.js'
import { jingle, ding, buzz } from './sound.js'
import { lookupVideo, searchUrl } from './youtube.js'
import { drawCard, shareCard } from './card.js'

const GHOST = { name: 'Alguém', color: '#F3E3C3', avatar: '👻' }
const person = (s, uid) => (s.people && s.people[uid]) || GHOST

function useTick(ms, on = true) {
  const [, set] = useState(0)
  useEffect(() => { if (!on) return; const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t) }, [ms, on])
}

/** Mantém a tela acesa enquanto `on`. */
function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return
    let lock = null, off = false
    const ask = () => navigator.wakeLock.request('screen').then((l) => { if (off) l.release(); else lock = l }, () => {})
    const again = () => { if (document.visibilityState === 'visible') ask() }
    ask()
    document.addEventListener('visibilitychange', again)
    return () => { off = true; document.removeEventListener('visibilitychange', again); if (lock) lock.release() }
  }, [on])
}

// sorteia entre as livres, para duas pessoas entrando juntas não ficarem com a mesma cor
function pickColor(used) {
  const free = COLORS.filter((c) => used.indexOf(c) < 0)
  const from = free.length ? free : COLORS
  return from[Math.floor(Math.random() * from.length)]
}

// ---------- peças ----------

const Face = ({ p, size = '' }) => (p.photo ? <img class={'face ' + size} src={p.photo} alt="" /> : <span class={'face ' + size} style={{ background: p.color }} aria-hidden="true">{p.avatar}</span>)

function QR({ text }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(text)
    q.make()
    return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true })
  }, [text])
  return <div class="qr" role="img" aria-label="QR Code para entrar na sala" dangerouslySetInnerHTML={{ __html: svg }} />
}

function Sheet({ title, onClose, children }) {
  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <header class="sheet-head"><h2>{title}</h2><button class="plain" onClick={onClose}>Fechar</button></header>
        {children}
      </div>
    </div>
  )
}

/** Nome que se preenche como letra de videokê enquanto o tempo passa. */
const Sung = ({ text, part }) => <span class="sung" style={{ '--f': Math.round(part * 100) + '%' }}>{text}</span>

const ICONS = {
  fila: 'M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11',
  mais: 'M12 5v14M5 12h14',
  palco: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  voto: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14c1 2 2.300 3 4 3s3-1 4-3M9 9.500v.1M15 9.500v.1',
}
const Icon = ({ name }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>

let rings = 0
/** Anel que vai da cor de quem canta até o violeta. part: 0 a 1. */
function Ring({ part, color, children }) {
  const id = useMemo(() => 'anel' + ++rings, [])
  const len = 2 * Math.PI * 88
  return (
    <div class="ring">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0.2" stop-color={color} /><stop offset="1" stop-color="#8B3DFF" /></linearGradient></defs>
        <circle cx="100" cy="100" r="88" class="ring-bg" />
        <circle cx="100" cy="100" r="88" class="ring-fg" stroke={`url(#${id})`} stroke-dasharray={len} stroke-dashoffset={len * (1 - Math.max(0, Math.min(1, part)))} transform="rotate(-90 100 100)" />
      </svg>
      <div class="ring-in">{children}</div>
    </div>
  )
}

const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
function Progress({ room, playback }) {
  useTick(500)
  if (!playback || !playback.dur) return <div class="progress"><div class="track" /></div>
  const t = Math.min(playback.dur, playback.t + (playback.state === 'playing' ? (room.now() - playback.at) / 1000 : 0))
  return <div class="progress"><div class="track"><i style={{ width: (t / playback.dur) * 100 + '%' }} /></div><span>{clock(t)} / {clock(playback.dur)}</span></div>
}

/** Luz do palco na cor de quem está cantando. */
const Glow = ({ color }) => <div class="glow" aria-hidden="true" style={{ background: `radial-gradient(closest-side, ${color}, transparent)` }} />

function Confetti({ color }) {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100 + '%', background: [color, '#8B3DFF', '#4CC2F1', '#FFFFFF'][i % 4],
    animationDelay: (Math.random() * 1.2).toFixed(2) + 's', animationDuration: (2.4 + Math.random() * 2).toFixed(2) + 's', '--r': Math.round(Math.random() * 720 - 360) + 'deg',
  })), [])
  return <div class="confetti" aria-hidden="true">{bits.map((b, i) => <i key={i} style={b} />)}</div>
}

/** Chuva de emojis: fica atrás de tudo, inclusive do vídeo, que nunca é coberto. */
function Rain({ votes, songId, people }) {
  const box = useRef()
  const seen = useRef({ song: null, counts: {} })
  useEffect(() => {
    const first = seen.current.song !== songId
    const before = first ? {} : seen.current.counts
    const counts = {}
    for (const uid of Object.keys(votes || {})) for (const e of EMOJIS) {
      const n = votes[uid][e.id] || 0
      const k = uid + e.id
      counts[k] = n
      if (first && n > 2) continue
      for (let i = before[k] || 0; i < n; i++) drop(e.char, (people || {})[uid])
    }
    seen.current = { song: songId, counts }
  }, [votes, songId])
  function drop(char, from) {
    const el = box.current
    if (!el || el.childElementCount > 60) return
    const d = document.createElement('span')
    const face = document.createElement('b')
    face.textContent = char
    d.appendChild(face)
    if (from) {
      const tag = document.createElement('i')
      tag.textContent = from.name
      tag.style.background = from.color
      d.appendChild(tag)
    }
    d.style.left = 2 + Math.random() * 80 + '%'
    d.style.setProperty('--s', (0.8 + Math.random() * 0.9).toFixed(2))
    d.style.setProperty('--d', (2.6 + Math.random() * 1.8).toFixed(2) + 's')
    d.style.setProperty('--r', Math.round(Math.random() * 24 - 12) + 'deg')
    d.onanimationend = () => d.remove()
    el.appendChild(d)
  }
  return <div class="rain" ref={box} aria-hidden="true" />
}

// ---------- players ----------

function StagePlayer({ room, clientId, makePlayer, visible }) {
  const slot = useRef()
  useEffect(() => {
    let engine
    const player = makePlayer(slot.current, {
      muted: false,
      onEnded: () => engine.onEnded(),
      onError: (w) => engine.onError(w),
      onBlocked: () => engine.onBlocked(),
    })
    engine = new Engine(room, player, clientId)
    const off = room.presence('stage/online')
    return () => { engine.destroy(); player.destroy(); off() }
  }, [room, clientId])
  useAwake(true)
  return <div class={'player' + (visible ? '' : ' away')}><div class="player-in" ref={slot} /></div>
}

function SingerPlayer({ room, state, makePlayer, visible }) {
  const slot = useRef()
  const live = useRef(state)
  live.current = state
  const songId = state.now.songId
  const [trouble, setTrouble] = useState(null)
  useEffect(() => {
    const videoId = live.current.songs[songId].videoId
    const player = makePlayer(slot.current, { muted: true, onError: setTrouble, onBlocked: () => setTrouble('tap') })
    const f = new Follower(player, room.now)
    player.cue(videoId)
    let loaded = false
    const t = setInterval(() => {
      const s = live.current
      if (!s.now || s.now.songId !== songId || s.now.phase !== 'play' || !s.playback) return
      const delay = (s.settings && s.settings.delay) || 0
      if (!loaded) {
        if (s.playback.state !== 'playing') return
        loaded = true
        player.load(videoId, f.target(s.playback, delay) + 1)
        f.quietUntil = room.now() + 4000
        return
      }
      if (player.state() === 'playing') setTrouble(null)
      f.tick(s.playback, delay)
      if (slot.current) slot.current.dataset.drift = f.drift == null ? '' : f.drift.toFixed(3)
    }, 250)
    return () => { clearInterval(t); player.destroy() }
  }, [songId])
  useAwake(true)
  return (
    <>
      <div class={'player' + (visible ? '' : ' away')}><div class="player-in" ref={slot} /></div>
      {visible && trouble && <p class="note">{trouble === 'tap' ? 'Toque no vídeo para a letra começar.' : 'O vídeo não abriu neste celular. Acompanhe a letra pelo palco.'}</p>}
    </>
  )
}

// ---------- momentos da música ----------

const send = (room, type, songId) => room.push('cmd', { type, songId, by: room.uid })

function Controls({ room, now, playback }) {
  const go = (t) => () => send(room, t, now.songId)
  if (now.phase === 'call') return (
    <div class="row">
      <button class="main" onClick={go('go')}>Começar já</button>
      {!now.hold && <button onClick={go('hold')}>Esperar</button>}
      <button onClick={go('skip')}>Pular</button>
    </div>
  )
  if (now.phase !== 'play') return null
  const paused = playback && playback.state === 'paused'
  return (
    <div class="row">
      <button onClick={go(paused ? 'resume' : 'pause')}>{paused ? 'Continuar' : 'Pausar'}</button>
      <button onClick={go('skip')}>Encerrar música</button>
    </div>
  )
}

function Call({ room, state, mine, controls }) {
  useTick(100)
  const n = state.now
  const p = person(state, n.singer)
  const song = state.songs[n.songId]
  const left = Math.max(0, n.endsAt - room.now())
  const by = song.by === n.singer ? 'Escolheu a própria música' : `Indicação de ${person(state, song.by).name}`
  return (
    <div class="call" role="status">
      <Glow color={p.color} />
      <Ring part={n.hold ? 1 : 1 - left / CALL_MS} color={p.color}>
        {n.hold ? <span class="ring-face">{p.avatar}</span> : <><strong>{Math.ceil(left / 1000)}</strong><span>segundos</span></>}
      </Ring>
      <div class="call-info">
        <p class="call-line">{mine ? 'É a sua vez!' : 'Agora é a vez de'}</p>
        <h1 class="call-name" style={{ '--cheia': p.color }}><Sung text={p.name} part={n.hold ? 1 : 1 - left / CALL_MS} /></h1>
        <div class="edge"><div class="edge-in"><strong>{song.title}</strong><span>{by}</span><span>{n.hold ? 'Esperando o sinal para começar' : mine ? 'Prepare o gogó e pegue o microfone!' : 'Chama no aplauso!'}</span></div></div>
        {controls && <Controls room={room} now={n} />}
      </div>
    </div>
  )
}

function Score({ room, state, power, onBoard }) {
  const n = state.now
  const p = person(state, n.singer)
  const s = state.songs[n.songId]
  const r = s.result || { score: null, counts: {} }
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (r.score == null) return
    const t0 = performance.now()
    const t = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / 1600)
      setShown(Math.round(r.score * (1 - Math.pow(1 - k, 3))))
      if (k === 1) clearInterval(t)
    }, 40)
    return () => clearInterval(t)
  }, [n.songId, r.score])
  const mine = n.singer === room.uid
  const place = 1 + entries(state.songs).filter((x) => x.status === 'done' && x.result && x.result.score > r.score).length
  return (
    <div class="score" role="status">
      {r.score >= 75 && <Confetti color={p.color} />}
      <h2>{mine ? 'Parabéns, você cantou!' : 'Fim da música!'}</h2>
      <p class="score-who"><Face p={p} size="big" /><span><strong>{p.name}</strong><span>{s.title}</span></span></p>
      {mine && <p class="celebra">{pick(CELEBRA, (r.score || 0) + n.songId.length)}</p>}
      {r.score == null
        ? <p class="score-none">Ninguém votou nessa. Fica para a próxima!</p>
        : <>
          <Ring part={shown / 100} color={p.color}><strong class="score-n" aria-label={`Nota ${showScore(r.score)}`}>{showScore(shown)}</strong><span>{cheer(r.score)}</span></Ring>
          <p class="score-votes">{EMOJIS.filter((e) => r.counts && r.counts[e.id]).map((e) => <span key={e.id}>{e.char} {r.counts[e.id]}</span>)}</p>
          <p class="quiet">{place === 1 ? 'Melhor nota da noite até agora' : `${place}ª melhor nota da noite`}</p>
        </>}
      {onBoard && <div class="stack">
        {power && <button class="main wide" onClick={() => send(room, 'skip', n.songId)}>Próxima música</button>}
        <button class="wide" onClick={onBoard}>Ver placar geral</button>
      </div>}
    </div>
  )
}

const STAR = 'M12 2.500l2.900 6.100 6.600.9-4.800 4.600 1.200 6.600L12 17.500l-5.900 3.200 1.200-6.600L2.500 9.500l6.600-.9z'
function Stars({ score }) {
  return (
    <div class="stars" role="img" aria-label={score == null ? 'Ainda sem nota' : `Nota até agora: ${showScore(score)}`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const f = Math.max(0, Math.min(1, (score || 0) / 20 - i))
        return <svg key={i} viewBox="0 0 24 24"><path d={STAR} class="star-off" /><path d={STAR} class="star-on" style={{ clipPath: `inset(0 ${100 - f * 100}% 0 0)` }} /></svg>
      })}
    </div>
  )
}

function EmojiPad({ room, state }) {
  const id = state.now.songId
  const votes = (state.votes || {})[id] || {}
  const my = votes[room.uid]
  const total = voteTotal(my)
  const audience = entries(state.people).filter((p) => p.online && p.id !== state.now.singer).length
  const live = scoreSong(votes, audience)
  const vote = (e) => {
    const v = {}
    for (const x of EMOJIS) v[x.id] = ((my && my[x.id]) || 0) + (x.id === e.id ? 1 : 0)
    buzz(15)
    room.update({ [`votes/${id}/${room.uid}`]: v })
  }
  return (
    <div class="pad">
      <h2>Mande reações para o palco</h2>
      <div class="pad-grid">
        {EMOJIS.map((e) => (
          <button key={e.id} class={my && my[e.id] ? 'emoji on' : 'emoji'} onClick={() => vote(e)} aria-label={e.label}>
            <b>{e.char}</b><span>{e.label}</span>{live.counts[e.id] ? <i>x{live.counts[e.id]}</i> : null}
          </button>
        ))}
        <div class="left"><b>{total}</b><span>{total === 1 ? 'reação sua nesta música' : 'reações suas nesta música'}</span></div>
      </div>
      <div class="live"><span>Nota até agora</span><Stars score={live.score} /></div>
    </div>
  )
}

function Sync({ room, state, open }) {
  const d = (state.settings && state.settings.delay) || 0
  const move = (x) => room.update({ 'settings/delay': Math.max(-1000, Math.min(3000, d + x)) })
  return (
    <details class="sync" open={open}>
      <summary>Ajustar o tempo da letra</summary>
      <div class="row">
        <button onClick={() => move(100)}>Está adiantada</button>
        <button onClick={() => move(-100)}>Está atrasada</button>
      </div>
      <p class="quiet">{d === 0 ? 'Sem ajuste. Cada toque corrige 0,1 segundo para a festa toda.' : `Ajuste atual: ${(Math.abs(d) / 1000).toFixed(1).replace('.', ',')} s ${d > 0 ? 'mais tarde' : 'mais cedo'}`}</p>
    </details>
  )
}

// ---------- adicionar e fila ----------

function Search({ search, picked, onPick }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const go = async (e) => {
    e.preventDefault()
    if (!q.trim() || busy) return
    setBusy(true); setFail(''); onPick(null)
    try { setList(await search(q)) } catch (err) {
      setList(null)
      setFail(err.message === 'quota' ? 'As buscas de hoje acabaram. Cole o link do vídeo logo abaixo.' : 'A busca não respondeu. Tente de novo ou cole o link logo abaixo.')
    }
    setBusy(false)
    if (document.activeElement) document.activeElement.blur()
  }
  const shown = picked ? [picked] : list
  return (
    <div class="field">
      <form onSubmit={go}>
        <label for="find">Procure a música</label>
        <div class="row"><input id="find" type="search" enterkeyhint="search" value={q} onInput={(e) => setQ(e.target.value)} placeholder="Nome da música ou artista" /><button disabled={busy}>{busy ? 'Buscando' : 'Buscar'}</button></div>
      </form>
      {fail && <p class="warn">{fail}</p>}
      {shown && shown.length === 0 && <p class="quiet">Nada encontrado. Tente outro nome.</p>}
      {shown && shown.length > 0 && <>
        <ul class="results">{shown.map((v) => (
          <li key={v.videoId}><button class={picked ? 'on' : ''} aria-pressed={!!picked} onClick={() => onPick(v)}>
            {v.thumb && <img src={v.thumb} alt="" width="96" height="72" />}
            <span><strong>{v.title}</strong><small>{v.channel}</small></span>
          </button></li>
        ))}</ul>
        {picked ? <button class="plain" onClick={() => onPick(null)}>Escolher outro vídeo</button> : <p class="quiet">Resultados do YouTube</p>}
      </>}
    </div>
  )
}

function AddSheet({ room, state, catalog, search, initial, onClose }) {
  const [picked, setPicked] = useState(null)
  const [text, setText] = useState(initial || '')
  const [find, setFind] = useState('')
  const [info, setInfo] = useState(null)
  const [title, setTitle] = useState('')
  const [singer, setSinger] = useState(room.uid)
  const [fail, setFail] = useState('')
  const id = picked ? picked.videoId : parseYouTube(text)
  const pick = (v) => { setPicked(v); setText(''); setInfo(v ? { title: v.title } : null); setTitle(v ? v.title.slice(0, 120) : '') }
  useEffect(() => {
    if (catalog || picked) return
    setInfo(null); setTitle('')
    if (!id) return
    let off = false
    lookupVideo(id).then((r) => { if (!off) { setInfo(r); setTitle(r.title || '') } })
    return () => { off = true }
  }, [id])
  const others = entries(state.people).filter((p) => p.id !== room.uid)
  const add = async () => {
    const song = {
      videoId: id, title: title.trim().slice(0, 120), by: room.uid, singer,
      status: singer === room.uid ? 'queued' : 'offered', addedAt: Math.round(room.now()),
    }
    if (singer !== room.uid) song.offeredTo = singer
    try { await room.push('songs', song); onClose() } catch (e) { setFail('A música não entrou na fila. Confira a internet e tente de novo.') }
  }
  const paste = () => navigator.clipboard.readText().then(setText, () => setFail('O navegador não deixou colar. Segure o dedo no campo e toque em Colar.'))
  return (
    <Sheet title="Adicionar música" onClose={onClose}>
      {catalog ? (
        <ul class="pick">{catalog.map((c) => (
          <li key={c.videoId}><button class={id === c.videoId ? 'on' : ''} onClick={() => { setText('https://youtu.be/' + c.videoId); setTitle(c.title) }}>{c.title}</button></li>
        ))}</ul>
      ) : search ? (
        <>
          <Search search={search} picked={picked} onPick={pick} />
          {!picked && <details class="sync" open={!!initial}>
            <summary>Colar um link do YouTube</summary>
          <div class="field">
            <label for="link">Link do vídeo</label>
            <div class="row"><input id="link" value={text} onInput={(e) => { setPicked(null); setText(e.target.value) }} placeholder="https://youtu.be/…" inputMode="url" />
              {navigator.clipboard && navigator.clipboard.readText && <button onClick={paste}>Colar</button>}</div>
            {text && !id && <p class="warn">Esse link não é de um vídeo do YouTube.</p>}
          </div>
          </details>}
        </>
      ) : (
        <>
          <form class="field" onSubmit={(e) => { e.preventDefault(); window.open(searchUrl(find), '_blank', 'noopener') }}>
            <label for="find">Procure no YouTube</label>
            <div class="row"><input id="find" value={find} onInput={(e) => setFind(e.target.value)} placeholder="Nome da música ou artista" /><button>Procurar</button></div>
            <p class="quiet">No vídeo escolhido, toque em Compartilhar, copie o link e volte aqui.</p>
          </form>
          <div class="field">
            <label for="link">Link do vídeo</label>
            <div class="row"><input id="link" value={text} onInput={(e) => { setPicked(null); setText(e.target.value) }} placeholder="https://youtu.be/…" inputMode="url" />
              {navigator.clipboard && navigator.clipboard.readText && <button onClick={paste}>Colar</button>}</div>
            {text && !id && <p class="warn">Esse link não é de um vídeo do YouTube.</p>}
          </div>
        </>
      )}
      {id && !catalog && !info && <p class="quiet">Buscando o nome do vídeo…</p>}
      {info && info.blocked && <p class="warn">O dono deste vídeo não deixa tocar fora do YouTube. Escolha outra versão.</p>}
      {info && !info.blocked && (
        <div class="field">
          <label for="title">Nome que aparece na fila</label>
          <input id="title" value={title} maxLength={120} onInput={(e) => setTitle(e.target.value)} placeholder="Escreva o nome da música" />
        </div>
      )}
      <fieldset class="field"><legend>Quem canta?</legend>
        <div class="chips">
          <button class={singer === room.uid ? 'chip on' : 'chip'} aria-pressed={singer === room.uid} onClick={() => setSinger(room.uid)}><Face p={person(state, room.uid)} />Eu</button>
          {others.map((p) => <button key={p.id} class={singer === p.id ? 'chip on' : 'chip'} aria-pressed={singer === p.id} onClick={() => setSinger(p.id)}><Face p={p} />{p.name}</button>)}
        </div>
        {singer !== room.uid && <p class="quiet">{person(state, singer).name} tem 20 segundos para aceitar. Se não aceitar, a música fica para você.</p>}
      </fieldset>
      {fail && <p class="warn">{fail}</p>}
      <button class="main wide" disabled={!id || !title.trim() || (info && info.blocked)} onClick={add}>{singer === room.uid ? 'Colocar na fila' : `Convidar ${person(state, singer).name}`}</button>
    </Sheet>
  )
}

function Queue({ room, state }) {
  const host = state.meta.host === room.uid
  const list = fairQueue(state.songs)
  const offers = entries(state.songs).filter((s) => s.status === 'offered').sort((a, b) => a.addedAt - b.addedAt)
  const item = (s, i) => {
    const p = person(state, s.singer)
    const me = s.singer === room.uid
    let sub = me ? 'Você canta' : `${p.name} canta`
    if (s.status === 'offered') sub = `Esperando ${p.name} aceitar`
    else if (s.returned) sub += `. ${person(state, s.offeredTo).name} ${s.returned === 'declined' ? 'recusou' : 'não respondeu'}`
    return (
      <li key={s.id} class={s.status === 'offered' ? 'offered' : ''}>
        <em>{s.status === 'offered' ? '?' : i + 1}</em><Face p={p} />
        <div class="grow"><strong>{s.title}</strong><span>{sub}</span></div>
        {(host || s.by === room.uid || me) && <button class="plain" onClick={() => room.update({ ['songs/' + s.id]: null })} aria-label={`Tirar ${s.title} da fila`}>Tirar</button>}
      </li>
    )
  }
  return (
    <section class="queue">
      <h2>Fila</h2>
      {list.length + offers.length === 0 && <p class="quiet">A fila está vazia. Coloque a primeira música.</p>}
      <ol>{list.map(item)}{offers.map(item)}</ol>
    </section>
  )
}

function Offer({ room, state, song }) {
  useTick(200)
  const left = Math.max(0, song.addedAt + OFFER_MS - room.now())
  useEffect(() => { ding(); buzz([80, 60, 80]) }, [song.id])
  const from = person(state, song.by)
  return (
    <div class="veil">
      <div class="sheet offer" role="alertdialog" aria-label="Convite para cantar">
        <Glow color={from.color} /><Face p={from} size="big" />
        <h2>{from.name} quer ouvir você cantar</h2>
        <p class="offer-song"><Sung text={song.title} part={1 - left / OFFER_MS} /></p>
        <div class="row">
          <button class="main" onClick={() => room.tx('songs/' + song.id, (s) => (s && s.status === 'offered' ? { ...s, status: 'queued' } : undefined))}>Aceitar</button>
          <button onClick={() => room.tx('songs/' + song.id, returnSong('declined'))}>Recusar</button>
        </div>
        <p class="quiet">Responda em {Math.ceil(left / 1000)} s</p>
      </div>
    </div>
  )
}

// ---------- telas ----------

function Landing({ onJoin, onCreate, onTv, error, startTv }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [tv, setTv] = useState(!!startTv)
  const ok = code.length === 5
  return (
    <main class="landing">
      <Glow color="#8B3DFF" />
      <h1 class="logo"><span>Karaokê</span><span>da Galera</span></h1>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) (tv ? onTv : onJoin)(code) }}>
        <label for="code">{tv ? 'Código da sala que vai tocar nesta tela' : 'Código da sala'}</label>
        <input id="code" class="code" value={code} onInput={(e) => setCode(cleanCode(e.target.value))} autocomplete="off" autocapitalize="characters" spellcheck={false} placeholder="5 letras" />
        <button class="main wide" disabled={!ok}>{tv ? 'Conectar tela' : 'Entrar na sala'}</button>
      </form>
      {error && <p class="warn" role="alert">{error}</p>}
      {!tv && !startTv && <button class="wide" disabled={busy} onClick={() => { setBusy(true); onCreate().finally(() => setBusy(false)) }}>Criar uma sala</button>}
      {!startTv && <button class="plain" onClick={() => setTv(!tv)}>{tv ? 'Voltar' : 'Usar esta tela como palco (TV ou notebook)'}</button>}
    </main>
  )
}

function Profile({ state, saved, onSave }) {
  const used = entries(state.people).map((p) => p.color)
  const [p, set] = useState(() => ({
    name: '', avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
    ...saved,
    color: saved && used.indexOf(saved.color) < 0 ? saved.color : pickColor(used),
  }))
  const name = p.name.trim()
  const selfie = (file) => {
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => {
      const c = document.createElement('canvas')
      c.width = c.height = 160
      const side = Math.min(im.width, im.height)
      c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 160, 160)
      set((q) => ({ ...q, photo: c.toDataURL('image/jpeg', 0.72) }))
      URL.revokeObjectURL(url)
    }
    im.onerror = () => URL.revokeObjectURL(url)
    im.src = url
  }
  return (
    <main class="profile">
      <div class="profile-me"><Glow color={p.color} /><Face p={p} size="huge" /><strong>{name || 'Seu nome'}</strong></div>
      <form onSubmit={(e) => { e.preventDefault(); if (name) onSave({ ...p, name }) }}>
        <div class="field"><label for="name">Como a galera te chama?</label>
          <input id="name" value={p.name} maxLength={16} autocomplete="nickname" onInput={(e) => set({ ...p, name: e.target.value })} /></div>
        <div class="field selfie">
          <label class="photo-btn" for="selfie">{p.photo ? 'Trocar a selfie' : 'Adicionar uma selfie (opcional)'}</label>
          <input id="selfie" class="hidden-input" type="file" accept="image/*" capture="user" onChange={(e) => e.target.files[0] && selfie(e.target.files[0])} />
          {p.photo && <button type="button" class="plain" onClick={() => set({ ...p, photo: undefined })}>Usar o avatar</button>}
        </div>
        <fieldset class="field"><legend>Sua cor</legend><div class="swatches">{COLORS.map((c, i) => (
          <button type="button" key={c} class={c === p.color ? 'on' : ''} style={{ background: c }} aria-label={`Cor ${i + 1}`} aria-pressed={c === p.color} onClick={() => set({ ...p, color: c })} />
        ))}</div></fieldset>
        <fieldset class="field"><legend>Seu avatar</legend><div class="avatars">{AVATARS.map((a) => (
          <button type="button" key={a} class={a === p.avatar ? 'on' : ''} aria-pressed={a === p.avatar} onClick={() => set({ ...p, avatar: a })}>{a}</button>
        ))}</div></fieldset>
        <button class="main wide" disabled={!name}>Entrar na festa</button>
      </form>
    </main>
  )
}

const Invite = ({ link, code, name }) => <div class="invite"><QR text={link} /><div>{name && <p class="room-name">{name}</p>}<p>Aponte a câmera ou digite o código</p><strong class="bigcode">{code}</strong></div></div>

function Rename({ room, name }) {
  const [v, setV] = useState(name || '')
  const [saved, setSaved] = useState(false)
  const save = () => room.update({ 'meta/name': v.trim().slice(0, 30) || null }).then(() => setSaved(true))
  return (
    <div class="field"><label for="sala-nome">Nome que aparece para todos</label>
      <div class="row"><input id="sala-nome" value={v} maxLength={30} placeholder={'Sala ' + room.code} onInput={(e) => { setV(e.target.value); setSaved(false) }} /><button onClick={save}>{saved ? 'Salvo' : 'Salvar'}</button></div>
    </div>
  )
}

function PartySheet({ room, state, link, clientId, demo, onClose }) {
  const host = state.meta.host === room.uid
  const [sure, setSure] = useState(false)
  const here = state.stage && state.stage.client === clientId
  return (
    <Sheet title="A festa" onClose={onClose}>
      <Invite link={link} code={room.code} name={state.meta.name} />
      {navigator.share && !demo && <button class="wide" onClick={() => navigator.share({ title: 'Karaokê da Galera', text: `Entra na sala ${room.code}`, url: link }).catch(() => {})}>Enviar o link</button>}
      <h3>Quem está aqui</h3>
      <div class="chips">{entries(state.people).map((p) => <span key={p.id} class={p.online ? 'chip' : 'chip off'}><Face p={p} />{p.name}{state.meta.host === p.id ? ' (host)' : ''}</span>)}</div>
      {host && <>
        <h3>Nome da sala</h3>
        <Rename room={room} name={state.meta.name} />
        <h3>Palco</h3>
        <p class="quiet">{here ? 'O vídeo e o som saem deste celular.' : state.stage ? 'O vídeo e o som saem de outra tela.' : 'Nenhuma tela escolhida.'}</p>
        {!here && <button class="wide" onClick={() => claim(room, clientId)}>Tocar neste celular</button>}
        <p class="quiet">Para usar a TV, abra este mesmo endereço nela, escolha “Usar esta tela como palco” e digite {room.code}.</p>
        <Sync room={room} state={state} open />
        {sure
          ? <div class="field"><p>Encerrar mostra o resumo da noite para todo mundo.</p><div class="row"><button class="main" onClick={() => { room.update({ 'meta/endedAt': Math.round(room.now()) }); onClose() }}>Encerrar a festa</button><button onClick={() => setSure(false)}>Continuar cantando</button></div></div>
          : <button class="wide" onClick={() => setSure(true)}>Encerrar a festa</button>}
      </>}
    </Sheet>
  )
}

const claim = (room, client, uid = room.uid) => room.update({ stage: { uid, client, online: true }, ['stageRequests/' + uid]: null })

const Ranking = ({ list }) => <ol class="ranking">{list.map((r, i) => <li key={r.who.uid}><em>{i + 1}</em><Face p={r.who} /><span class="grow">{r.who.name}</span><strong>{showScore(r.avg)}</strong></li>)}</ol>

function Board({ state, onClose }) {
  const list = nightSummary(state).ranking
  return <Sheet title="Placar geral" onClose={onClose}>{list.length ? <><p class="quiet">Média das notas de cada um</p><Ranking list={list} /></> : <p class="quiet">Ninguém cantou ainda.</p>}</Sheet>
}

function Summary({ room, state, tv, demo }) {
  const s = useMemo(() => nightSummary(state), [state])
  const host = state.meta.host === room.uid
  const [msg, setMsg] = useState('')
  const [card, setCard] = useState('')
  const share = () => (demo
    ? drawCard(s).then((c) => setCard(c.toDataURL('image/png')))
    : shareCard(s).then((how) => setMsg(how === 'saved' ? 'Imagem salva. Agora é só mandar no WhatsApp.' : ''))
  ).catch(() => setMsg('Não deu para criar a imagem neste navegador.'))
  const Award = ({ label, who, detail, big }) => (
    <div class={big ? 'award big' : 'award'} style={{ '--cor': who ? who.color : '#FFFFFF' }}>
      <p>{label}</p><strong>{who && <span aria-hidden="true">{who.avatar} </span>}{who ? who.name : detail}</strong>{who && <p>{detail}</p>}
    </div>
  )
  return (
    <main class={tv ? 'summary tv-summary' : 'summary'}>
      <h1>A noite em {s.total} {s.total === 1 ? 'música' : 'músicas'}</h1>
      {s.total === 0 && <p class="quiet">Ninguém cantou desta vez.</p>}
      <div class="awards">
        {s.mvp && <Award big label="MVP do rolê" who={s.mvp.who} detail={`Média ${showScore(s.mvp.avg)} em ${s.mvp.songs} ${s.mvp.songs === 1 ? 'música' : 'músicas'}`} />}
        {s.titles.interacao && <Award label="Mais interações" who={s.titles.interacao.who} detail={`${s.titles.interacao.emojis} ${s.titles.interacao.emojis === 1 ? 'reação' : 'reações'}`} />}
        {s.titles.cantou && <Award label="Mais cantou" who={s.titles.cantou.who} detail={`${s.titles.cantou.songs} ${s.titles.cantou.songs === 1 ? 'música' : 'músicas'}`} />}
        {s.titles.pontuacao && <Award label="Melhor pontuação" who={s.titles.pontuacao.who} detail={`${showScore(s.titles.pontuacao.score)} em ${s.titles.pontuacao.title}`} />}
        {s.topSong && <Award label={s.topSong.times > 1 ? `Mais cantada, ${s.topSong.times} vezes` : 'Música da noite'} detail={s.topSong.title} />}
      </div>
      {!tv && s.total > 0 && <button class="main wide" onClick={share}>Compartilhar o resumo</button>}
      {msg && <p class="quiet">{msg}</p>}
      {card && <img class="card-img" src={card} alt="Cartão com o resumo da noite" />}
      {s.ranking.length > 1 && <Ranking list={s.ranking} />}
      {host && !tv && <button class="wide" onClick={() => room.update({ 'meta/endedAt': null })}>Reabrir a festa</button>}
    </main>
  )
}

function useJingle(now, on) {
  const key = now && now.phase === 'call' ? now.songId : null
  useEffect(() => { if (key && on) { jingle(); buzz([200, 100, 200, 100, 400]) } }, [key, on])
}

function Phone({ room, state, app }) {
  const { clientId, makePlayer, link, catalog, search, pending } = app
  const [sheet, setSheet] = useState(pending.current ? 'add' : null)
  const { now, playback } = state
  const me = person(state, room.uid)
  const host = state.meta.host === room.uid
  const isStage = host && state.stage && state.stage.client === clientId
  const singing = now && now.singer === room.uid
  const playing = now && now.phase === 'play'
  const power = host || singing
  useJingle(now, isStage || singing)
  // quem indicou também devolve a música vencida, caso o palco ainda não esteja aberto
  useEffect(() => {
    const t = setInterval(() => {
      for (const s of entries(state.songs)) if (s.status === 'offered' && (s.by === room.uid || s.singer === room.uid) && room.now() > s.addedAt + OFFER_MS) room.tx('songs/' + s.id, returnSong('timeout'))
    }, 1000)
    return () => clearInterval(t)
  }, [state.songs])
  const offer = entries(state.songs).filter((s) => s.status === 'offered' && s.singer === room.uid && room.now() < s.addedAt + OFFER_MS)[0]
  const request = host ? entries(Object.keys(state.stageRequests || {}).reduce((o, k) => ({ ...o, [k]: { client: state.stageRequests[k] } }), {}))[0] : null
  const failed = entries(state.songs).filter((s) => s.status === 'failed' && room.now() - s.endedAt < 15000)[0]
  const p = now && person(state, now.singer)
  const song = now && state.songs[now.songId]
  const next = fairQueue(state.songs)[0]
  const [tab, setTab] = useState('fila')
  const phase = now ? now.phase : ''
  useEffect(() => setTab(phase === 'play' || phase === 'score' ? 'palco' : 'fila'), [phase, now && now.songId])

  const motivate = !singing && !playing && !entries(state.songs).some((s) => s.by === room.uid && (s.status === 'queued' || s.status === 'offered'))
  const notices = <>
    {request && <div class="ask"><p>Uma tela quer ser o palco da sala. O vídeo e o som vão sair dela.</p><div class="row"><button class="main" onClick={() => claim(room, request.client, request.id)}>Liberar tela</button><button onClick={() => room.update({ ['stageRequests/' + request.id]: null })}>Recusar</button></div></div>}
    {failed && <p class="note">“{failed.title}” {failed.why === 'blocked' ? 'não pode tocar fora do YouTube' : 'não abriu'} e saiu da fila. Tente outra versão.</p>}
    {!state.stage && (host
      ? <div class="ask"><h2>De onde sai o som?</h2><p>Conecte a caixa Bluetooth ao aparelho que vai tocar os vídeos.</p><button class="main wide" onClick={() => claim(room, clientId)}>Deste celular</button><button class="wide" onClick={() => setSheet('party')}>De uma TV ou notebook</button></div>
      : <p class="note">O host ainda vai abrir o palco. Já dá para colocar músicas na fila.</p>)}
    {state.stage && !state.stage.online && <p class="note">O palco desconectou. {host ? 'Reabra a página na tela do palco ou escolha outra em “Festa e palco”.' : 'O host precisa reabrir.'}</p>}
  </>
  const covered = now && now.phase === 'call' && (singing || isStage)
  const card = now && now.phase !== 'score' && !covered && (
    <section class="now" style={{ '--cor': p.color }}>
      <p class="now-who"><Face p={p} size="big" /><span><small>{playing ? 'Cantando agora' : 'Vai cantar'}</small><strong>{singing ? 'Você' : p.name}</strong><span>{song.title}</span></span></p>
      {playing && <Progress room={room} playback={playback} />}
      {power && (tab === 'palco' || !playing) && <Controls room={room} now={now} playback={playback} />}
    </section>
  )
  const nav = (id, icon, label, on, click) => <button key={id} class={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={click}><Icon name={icon} />{label}</button>

  return (
    <div class={'phone' + (singing && playing ? ' singing' : '')}>
      {p && <Glow color={p.color} />}
      <Rain votes={now && (state.votes || {})[now.songId]} songId={now && now.songId} people={state.people} />
      <header class="bar">
        <button class="plain who" onClick={() => setSheet('party')}><Face p={me} /><span>{state.meta.name || 'Sala ' + room.code}</span></button>
        <button class="small" onClick={() => setSheet('party')}>{host ? 'Festa e palco' : 'Convidar'}</button>
      </header>
      {isStage && <StagePlayer room={room} clientId={clientId} makePlayer={makePlayer} visible={!!playing} />}
      {singing && !isStage && now.phase !== 'score' && <SingerPlayer key={now.songId} room={room} state={state} makePlayer={makePlayer} visible={!!playing} />}
      {tab === 'fila'
        ? <div class="body" key="fila">
          {notices}
          {card}
          {motivate && <section class="motiva"><p>{pick(MOTIVA, room.now() / 60000)}</p></section>}
          <button class="main wide" onClick={() => setSheet('add')}>Adicionar música</button>
          <Queue room={room} state={state} />
        </div>
        : <div class="body" key="palco">
          {notices}
          {!now && <p class="note">O palco está livre. Coloque uma música na fila para começar.</p>}
          {card}
          {playing && playback && playback.state === 'blocked' && isStage && <p class="note">Toque no vídeo para a música começar.</p>}
          {playing && !singing && <EmojiPad room={room} state={state} />}
          {playing && singing && !isStage && <Sync room={room} state={state} />}
          {now && now.phase === 'score' && <Score room={room} state={state} power={power} onBoard={() => setSheet('board')} key={now.songId} />}
          {playing && singing && next && <p class="upnext">A seguir: <strong>{person(state, next.singer).name}</strong>, {next.title}</p>}
        </div>}
      <nav class="nav" aria-label="Seções">
        {nav('fila', 'fila', 'Fila', tab === 'fila', () => setTab('fila'))}
        {nav('add', 'mais', 'Adicionar', false, () => setSheet('add'))}
        {nav('palco', singing ? 'palco' : 'voto', singing ? 'Cantar' : 'Votar', tab === 'palco', () => setTab('palco'))}
      </nav>
      {covered && <div class="cover"><Call room={room} state={state} mine={singing} controls={power} /></div>}
      {sheet === 'add' && <AddSheet room={room} state={state} catalog={catalog} search={search} initial={pending.current} onClose={() => { pending.current = ''; setSheet(null) }} />}
      {sheet === 'party' && <PartySheet room={room} state={state} link={link} clientId={clientId} demo={!!catalog} onClose={() => setSheet(null)} />}
      {sheet === 'board' && <Board state={state} onClose={() => setSheet(null)} />}
      {offer && <Offer key={offer.id} room={room} state={state} song={offer} />}
    </div>
  )
}

function Tv({ room, state, app }) {
  const { clientId, makePlayer, link } = app
  const { now } = state
  const mine = state.stage && state.stage.client === clientId
  const host = state.meta.host === room.uid
  useEffect(() => {
    if (!mine) { if (host) claim(room, clientId); else room.update({ ['stageRequests/' + room.uid]: clientId }) }
  }, [])
  useJingle(now, mine)
  if (!mine) return (
    <main class="tv tv-wait"><h1>{state.stage && !(state.stageRequests || {})[room.uid] ? 'O palco está em outra tela' : 'Libere esta tela no celular do host'}</h1>
      <p>Sala {room.code}</p>
      <button class="main" onClick={() => room.update({ ['stageRequests/' + room.uid]: clientId })}>Pedir de novo</button></main>
  )
  const playing = now && now.phase === 'play'
  const p = now && person(state, now.singer)
  const next = fairQueue(state.songs).slice(0, 4)
  const people = entries(state.people).filter((x) => x.online)
  return (
    <div class="tv">
      <Glow color={p ? p.color : '#8B3DFF'} />
      <Rain votes={now && (state.votes || {})[now.songId]} songId={now && now.songId} people={state.people} />
      <div class="tv-left">
        <StagePlayer room={room} clientId={clientId} makePlayer={makePlayer} visible={!!playing} />
        {!now && <div class="tv-idle"><h1 class="logo"><span>Karaokê</span><span>da Galera</span></h1><p>{state.meta.name ? state.meta.name + ' · ' : ''}{people.length ? 'Coloque uma música na fila para começar' : 'Entre na sala pelo celular'}</p><div class="tv-faces">{people.map((x) => <span key={x.id}><Face p={x} size="big" />{x.name}</span>)}</div></div>}
        {now && now.phase === 'score' && <div class="tv-score"><Score room={room} state={state} key={now.songId} /></div>}
        {playing && <p class="tv-now"><Face p={p} size="big" /><span><strong>{p.name}</strong><span>{state.playback && state.playback.state === 'blocked' ? 'Toque no vídeo ou aperte OK para começar' : state.songs[now.songId].title}</span><Progress room={room} playback={state.playback} /></span></p>}
      </div>
      <aside class="tv-side">
        <Invite link={link} code={room.code} name={state.meta.name} />
        <h2>Próximas</h2>
        {next.length ? <ol>{next.map((s) => <li key={s.id}><Face p={person(state, s.singer)} /><div><strong>{person(state, s.singer).name}</strong><span>{s.title}</span></div></li>)}</ol> : <p>Ninguém na fila ainda</p>}
      </aside>
      {now && now.phase === 'call' && <div class="cover"><Call room={room} state={state} /></div>}
    </div>
  )
}

function Room({ code, tv, app, onLeave }) {
  const room = useMemo(() => app.client.room(code), [code])
  const [state, setState] = useState(null)
  useEffect(() => room.sub(setState), [room])
  const joined = !!(state && state.meta && state.people && state.people[room.uid])
  useEffect(() => { if (joined && !tv) return room.presence(`people/${room.uid}/online`) }, [room, joined])
  if (!state) return <main class="landing"><p>Abrindo a sala…</p></main>
  if (!state.meta) return <main class="landing"><h1>A sala {code} não existe</h1><p>Confira as letras com quem criou a festa.</p><button class="main wide" onClick={onLeave}>Digitar outro código</button></main>
  const view = { ...app, link: app.linkFor(code) }
  if (state.meta.endedAt) return <Summary room={room} state={state} tv={tv} demo={!!app.catalog} />
  if (tv) return <Tv room={room} state={state} app={view} />
  if (!joined) return <Profile state={state} saved={app.saved.get('profile')} onSave={(p) => {
    const me = { name: p.name, color: p.color, avatar: p.avatar, ...(p.photo ? { photo: p.photo } : {}) }
    app.saved.set('profile', me)
    room.update({ ['people/' + room.uid]: { ...me, joinedAt: Math.round(room.now()), online: true } })
  }} />
  return <Phone room={room} state={state} app={view} />
}

export function App({ app, start }) {
  const [at, setAt] = useState(start || {})
  const [error, setError] = useState('')
  const root = useRef()
  const go = (x) => { setError(''); setAt(x); if (app.onRoute) app.onRoute(x) }
  useEffect(() => {
    const el = root.current
    const fit = () => {
      const w = el.clientWidth, ht = el.clientHeight
      el.style.setProperty('--u', w / 100 + 'px')
      el.style.setProperty('--h', ht + 'px')
      el.classList.toggle('land', w > ht && ht < 560)
    }
    fit()
    if (!window.ResizeObserver) { window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit) }
    const o = new ResizeObserver(fit)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const create = async () => {
    try {
      let code
      do code = newCode(); while (await app.client.exists(code))
      await app.client.room(code).update({ meta: { host: app.client.uid, createdAt: Math.round(app.client.now()) } })
      go({ code })
    } catch (e) { setError('A sala não foi criada. Confira a internet e tente de novo.') }
  }
  return (
    <div class="app" ref={root}>
      {at.code
        ? <Room key={at.code + !!at.tv} code={at.code} tv={at.tv} app={app} onLeave={() => go({})} />
        : <Landing onJoin={(code) => go({ code })} onTv={(code) => go({ code, tv: true })} onCreate={create} error={error} startTv={app.fireTv} />}
    </div>
  )
}

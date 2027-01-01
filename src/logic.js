// Regras do jogo, sem tela nem rede. Tudo aqui é testado em test/logic.test.mjs.

export const CALL_MS = 10000
export const SCORE_MS = 10000
export const OFFER_MS = 20000
export const MAX_VOTES = 10 // só para a demonstração; as reações não têm limite na festa

export const EMOJIS = [
  { id: 'fogo', char: '🔥', value: 10, label: 'Fogo' },
  { id: 'amor', char: '😍', value: 9, label: 'Amei' },
  { id: 'palma', char: '👏', value: 8, label: 'Palmas' },
  { id: 'riso', char: '😂', value: 7, label: 'Zoeira' },
  { id: 'tomate', char: '🍅', value: 2, label: 'Tomate' },
]

export const COLORS = [
  '#FFD21F', '#FF9A3D', '#FF7A6B', '#FF8FC7', '#D9A6FF',
  '#8FD3FF', '#5FE3D0', '#7BEB8A', '#D3F25A', '#F3E3C3',
]

export const AVATARS = ['🦜', '🐆', '🐬', '🐢', '🐸', '🦊', '🐙', '🦄', '🍍', '🍄', '🌵', '👽', '🤠', '👻', '🎸', '🎺']

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ'
export function newCode(rand = Math.random) {
  let s = ''
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]
  return s
}
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5)

/** Aceita link de vídeo, youtu.be, shorts, embed, live, ou texto compartilhado que contenha um deles. */
export function parseYouTube(text) {
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:shorts\/|embed\/|live\/|v\/|(?:watch)?\?(?:[^\s#]*&)?v=))([\w-]{11})(?![\w-])/i.exec(text || '')
  return m ? m[1] : null
}

export const entries = (o) => Object.keys(o || {}).map((id) => Object.assign({ id }, o[id]))

/**
 * Fila justa: canta quem está há mais tempo sem cantar (quem ainda não cantou vem antes).
 * Entre empatados, vale a ordem de chegada da música. Ninguém canta duas seguidas se houver outra pessoa na fila.
 */
export function fairQueue(songs) {
  const all = entries(songs)
  const last = {}
  for (const s of all) {
    if (s.status === 'playing') last[s.singer] = Infinity
    else if (s.endedAt && s.status === 'done') last[s.singer] = Math.max(last[s.singer] || 0, s.endedAt)
  }
  const bySinger = {}
  const waiting = all.filter((s) => s.status === 'queued').sort((a, b) => a.addedAt - b.addedAt || (a.id < b.id ? -1 : 1))
  for (const s of waiting) (bySinger[s.singer] = bySinger[s.singer] || []).push(s)
  // turnos: número crescente do último turno de cada pessoa; 0 = nunca cantou
  const turn = {}
  Object.keys(last).sort((a, b) => last[a] - last[b]).forEach((uid, i) => { turn[uid] = i + 1 })
  let n = Object.keys(last).length
  const out = []
  while (out.length < waiting.length) {
    const next = Object.keys(bySinger)
      .filter((u) => bySinger[u].length)
      .sort((a, b) => (turn[a] || 0) - (turn[b] || 0) || bySinger[a][0].addedAt - bySinger[b][0].addedAt)[0]
    out.push(bySinger[next].shift())
    turn[next] = ++n
  }
  return out
}

export const voteTotal = (v) => EMOJIS.reduce((n, e) => n + ((v && v[e.id]) || 0), 0)

/**
 * Nota democrática de 0 a 100: cada pessoa vale o mesmo, não importa quantos emojis mandou.
 * Até 90 pontos pela média do público e até 10 pela participação.
 */
export function scoreSong(votes, audience) {
  const counts = {}
  const means = []
  for (const v of Object.values(votes || {})) {
    const total = voteTotal(v)
    if (!total) continue
    let sum = 0
    for (const e of EMOJIS) {
      const n = v[e.id] || 0
      sum += n * e.value
      if (n) counts[e.id] = (counts[e.id] || 0) + n
    }
    means.push(sum / total)
  }
  const voters = means.length
  if (!voters) return { score: null, voters: 0, emojis: 0, counts: {} }
  const mean = means.reduce((a, b) => a + b, 0) / voters
  const part = Math.min(1, voters / Math.max(voters, audience || 0))
  return {
    score: Math.round(mean * 9 + part * 10),
    voters,
    emojis: Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
  }
}

export function nightSummary(state) {
  const people = state.people || {}
  const done = entries(state.songs).filter((s) => s.status === 'done').sort((a, b) => a.endedAt - b.endedAt)
  const who = (uid) => Object.assign({ uid, name: 'Alguém', color: '#F3E3C3', avatar: '👻' }, people[uid])

  const perSinger = {}
  for (const s of done) {
    const p = (perSinger[s.singer] = perSinger[s.singer] || { sum: 0, scored: 0, songs: 0 })
    p.songs++
    if (s.result && s.result.score != null) { p.sum += s.result.score; p.scored++ }
  }
  const ranking = Object.keys(perSinger)
    .map((uid) => ({ who: who(uid), songs: perSinger[uid].songs, avg: perSinger[uid].scored ? Math.round(perSinger[uid].sum / perSinger[uid].scored) : null }))
    .sort((a, b) => (b.avg == null ? -1 : b.avg) - (a.avg == null ? -1 : a.avg) || b.songs - a.songs)

  const perVideo = {}
  for (const s of done) (perVideo[s.videoId] = perVideo[s.videoId] || { title: s.title, times: 0 }).times++
  const topSong = Object.values(perVideo).sort((a, b) => b.times - a.times)[0] || null

  const sent = {}
  for (const byUser of Object.values(state.votes || {}))
    for (const uid of Object.keys(byUser)) sent[uid] = (sent[uid] || 0) + voteTotal(byUser[uid])
  const fan = Object.keys(sent).sort((a, b) => sent[b] - sent[a])[0]

  const best = done.filter((s) => s.result && s.result.score != null).sort((a, b) => b.result.score - a.result.score)[0]
  const most = ranking.slice().sort((a, b) => b.songs - a.songs || (b.avg || 0) - (a.avg || 0))[0]
  return {
    titles: {
      interacao: fan && sent[fan] ? { who: who(fan), emojis: sent[fan] } : null,
      cantou: most || null,
      pontuacao: best ? { who: who(best.singer), score: best.result.score, title: best.title } : null,
    },
    total: done.length,
    singers: ranking.length,
    ranking,
    mvp: ranking[0] && ranking[0].avg != null ? ranking[0] : null,
    topSong,
    topFan: fan && sent[fan] ? { who: who(fan), emojis: sent[fan] } : null,
    best: best ? { title: best.title, score: best.result.score, who: who(best.singer) } : null,
  }
}

/** Nota interna de 0 a 100, mostrada de 0 a 10: 94 vira "9,4". */
export const showScore = (n) => (n == null ? 'sem nota' : n >= 100 ? '10' : (n / 10).toFixed(1).replace('.', ','))
export const cheer = (n) => (n >= 90 ? 'Showzaço!' : n >= 75 ? 'Mandou bem!' : n >= 50 ? 'Valeu a coragem!' : 'Faltou ensaio!')

export const MOTIVA = [
  'Ainda sem música na fila? Escolha a sua e mostre para a galera.',
  'A plateia está esperando você. Qual música é a sua?',
  'Você tem talento de sobra. Coloque uma música e vá para o palco.',
  'Ninguém canta sozinho nesta festa. Adicione uma música e chame alguém!',
]
export const CELEBRA = [
  'Mandou bem demais! A galera aplaudiu.',
  'Essa vai para a história da festa!',
  'Show de bola! Bora para a próxima?',
  'Deu o sangue no palco. Parabéns!',
]
export const pick = (list, seed) => list[Math.abs(Math.floor(seed)) % list.length]

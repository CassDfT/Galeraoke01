import { showScore } from './logic.js'

// Cartão da noite em imagem, para mandar no WhatsApp.
export async function drawCard(s) {
  await document.fonts.load('80px "Bowlby One"')
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1350
  const g = c.getContext('2d')
  const text = (t, x, y, size, color, font = 'Bowlby One', max = 920) => {
    let n = size
    do g.font = `${font === 'Bowlby One' ? '' : '600 '}${n}px "${font}", "Noto Color Emoji", sans-serif`; while (g.measureText(t).width > max && --n > 26)
    while (g.measureText(t).width > max && t.length > 4) t = t.slice(0, -2).trimEnd() + '…'
    g.fillStyle = color
    g.fillText(t, x, y)
  }
  const ink = '#140C26', body = 'Figtree Variable'
  const bg = g.createLinearGradient(0, 0, 1080, 1350)
  bg.addColorStop(0, '#3A1478')
  bg.addColorStop(0.5, '#140C26')
  bg.addColorStop(1, '#14245C')
  g.fillStyle = bg
  g.fillRect(0, 0, 1080, 1350)
  text('Karaokê da Galera', 80, 150, 78, '#FFFFFF')
  text(`${new Date().toLocaleDateString('pt-BR')}, ${s.total} ${s.total === 1 ? 'música' : 'músicas'} e ${s.singers} ${s.singers === 1 ? 'cantor' : 'cantores'}`, 80, 215, 38, '#CFC4EA', body)
  let y = 270
  const block = (h, color, label, name, detail, size) => {
    g.fillStyle = color
    g.fillRect(0, y, 1080, h)
    text(label, 80, y + 62, 36, ink, body)
    text(name, 80, y + 62 + size * 1.15, size, ink)
    if (detail) text(detail, 80, y + h - 36, 36, ink, body)
    y += h
  }
  if (s.mvp) block(390, s.mvp.who.color, 'MVP do rolê', `${s.mvp.who.avatar} ${s.mvp.who.name}`, `Média ${showScore(s.mvp.avg)} em ${s.mvp.songs} ${s.mvp.songs === 1 ? 'música' : 'músicas'}`, 150)
  if (s.best) block(225, s.best.who.color, 'Maior nota', `${showScore(s.best.score)} de ${s.best.who.name}`, s.best.title, 72)
  if (s.topFan) block(225, s.topFan.who.color, 'Mais mandou emoji', `${s.topFan.who.avatar} ${s.topFan.who.name}`, `${s.topFan.emojis} ${s.topFan.emojis === 1 ? 'emoji' : 'emojis'}`, 72)
  if (s.topSong) block(190, '#FFFFFF', s.topSong.times > 1 ? `Mais cantada, ${s.topSong.times} vezes` : 'Música da noite', s.topSong.title, '', 62)
  return c
}

export async function shareCard(s) {
  const c = await drawCard(s)
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
  const file = new File([blob], 'karaoke-da-galera.png', { type: 'image/png' })
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared' } catch (e) { if (e.name === 'AbortError') return 'shared' }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return 'saved'
}

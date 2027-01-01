// Setas movem o foco para o botão ou campo mais próximo na direção pressionada.
// Enter (OK no controle) já aciona o botão focado. Nas caixas de texto, esquerda e direita seguem digitando.
const SEL = 'button:not([disabled]), input, select, textarea, a[href], summary'
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

function reachable(scope) {
  return [...scope.querySelectorAll(SEL)].filter((el) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[aria-hidden="true"]')
  })
}

export function initRemote() {
  document.addEventListener('keydown', (e) => {
    const dir = DIRS[e.key]
    if (!dir) return
    const cur = document.activeElement
    const veil = document.querySelector('.veil')
    const els = reachable(veil || document)
    if (!cur || !els.includes(cur)) { if (els[0]) { els[0].focus(); e.preventDefault() } return }
    if (cur.tagName === 'INPUT' && dir[0] !== 0) return
    const a = cur.getBoundingClientRect()
    const cx = a.left + a.width / 2, cy = a.top + a.height / 2
    let best = null, score = Infinity
    for (const el of els) {
      if (el === cur) continue
      const b = el.getBoundingClientRect()
      const dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy
      const along = dir[0] ? dx * dir[0] : dy * dir[1]
      const across = dir[0] ? Math.abs(dy) : Math.abs(dx)
      if (along <= 4) continue
      const s = along + across * 2.5
      if (s < score) { score = s; best = el }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); e.preventDefault() }
  })
}

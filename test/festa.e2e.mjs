// Festa completa com 3 celulares e uma TV, usando os emuladores do Firebase e as regras reais.
// Antes: firebase emulators:start --only auth,database --project demo-karaoke
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright')

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' }
const srv = createServer((q, r) => {
  let f = 'docs' + new URL(q.url, 'http://x').pathname
  if (f.endsWith('/')) f += 'index.html'
  if (!existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' })
  r.end(readFileSync(f))
}).listen(0)
const url = `http://127.0.0.1:${srv.address().port}/`
const shots = process.env.SHOTS
const b = await chromium.launch({ executablePath: process.env.CHROME })
const errors = []
async function device(name, size = { width: 360, height: 740 }) {
  const c = await b.newContext({ viewport: size, locale: 'pt-BR' })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(name + ': ' + e.message))
  p.on('console', (m) => { if (/permission_denied|PERMISSION/i.test(m.text())) errors.push(name + ': ' + m.text()) })
  p.setDefaultTimeout(15000)
  p.nome = name
  return p
}
const snap = (p, n) => (shots ? p.screenshot({ path: `${shots}/${n}.png` }) : null)
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
const join = async (p, name, code) => {
  await p.goto(url + `?teste=1&sala=${code}`)
  await p.getByLabel('Como a galera te chama?').fill(name)
  await click(p, 'Entrar na festa')
  await p.getByText('Sala ' + code).waitFor()
}
const add = async (p, n, title, who) => {
  await click(p, 'Adicionar música')
  if (n === 2) { // pela busca (API simulada)
    await p.getByLabel('Procure a música').fill('dois')
    await click(p, 'Buscar')
    await p.getByRole('button', { name: /Música Dois/ }).click()
    await snap(p, '3b-busca')
  } else {
    await p.getByText('Colar um link do YouTube').click()
    await p.getByLabel('Link do vídeo').fill('https://youtu.be/teste00000' + n)
    await p.getByLabel('Nome que aparece na fila').fill(title)
  }
  if (who) await click(p, who)
  await click(p, who ? 'Convidar ' + who : 'Colocar na fila')
  await p.getByRole('dialog').waitFor({ state: 'detached' })
}

try {
  const [ana, beto, cida, tv] = await Promise.all([device('Ana'), device('Beto'), device('Cida'), device('TV', { width: 1280, height: 720 })])
  for (const p of [ana, beto, cida, tv]) {
    await p.route(/youtube\.com\/oembed|noembed/, (r) => r.abort())
    await p.route(/googleapis\.com\/youtube/, (r) => r.fulfill({ json: { items: [{ id: { videoId: 'teste000002' }, snippet: { title: 'Música Dois', channelTitle: 'Canal &amp; Cia', thumbnails: {} } }] }, headers: { 'access-control-allow-origin': '*' } }))
  }
  await ana.goto(url + '?teste=1')
  await ana.getByLabel('Código da sala').waitFor()
  await snap(ana, '1-entrada')
  await click(ana, 'Criar uma sala')
  await ana.waitForURL(/sala=/)
  const code = new URL(ana.url()).searchParams.get('sala')
  await ana.getByLabel('Como a galera te chama?').fill('Ana')
  await snap(ana, '2-perfil')
  await ana.setViewportSize({ width: 1280, height: 720 })
  await ana.getByLabel('Como a galera te chama?').focus()
  await ana.keyboard.press('ArrowDown')
  const foco = await ana.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent)
  assert.match(foco, /Cor/, 'seta para baixo leva à cor: ' + foco)
  await snap(ana, '2b-perfil-tv')
  await ana.setViewportSize({ width: 360, height: 740 })
  await click(ana, 'Entrar na festa')
  await Promise.all([join(beto, 'Beto', code), join(cida, 'Cida', code)])
  await snap(ana, '3-sala')

  // TV entra pelo código e só vira palco quando o host libera
  await tv.goto(url + '?teste=1')
  await click(tv, 'Usar esta tela como palco (TV ou notebook)')
  await tv.getByLabel('Código da sala que vai tocar nesta tela').fill(code.toLowerCase())
  await click(tv, 'Conectar tela')
  await tv.getByText('Libere esta tela').waitFor()
  await click(ana, 'Liberar tela')
  await tv.getByText('Próximas').waitFor()

  // Ana indica Cida, que recusa: volta para Ana. Ana indica Beto, que aceita.
  await add(ana, 1, 'Música Um', 'Cida')
  await cida.getByText('Ana quer ouvir você cantar').waitFor()
  await snap(cida, '4-convite')
  await click(cida, 'Recusar')
  await tv.getByText('Agora é a vez de').waitFor()
  assert.match(await tv.locator('.call-name').innerText(), /Ana/)
  await ana.getByText('É a sua vez!').waitFor()
  await ana.waitForTimeout(500)
  await snap(ana, '5-sua-vez'); await snap(tv, '5b-vez-tv')
  await click(ana, 'Esperar')
  await add(beto, 2, 'Música Dois', 'Cida')
  await click(cida, 'Aceitar')
  await beto.getByText('Cida canta').waitFor()
  await click(ana, 'Começar já')

  // plateia vota; cantora não tem votos; só host e cantora têm controles
  await beto.getByRole('button', { name: 'Fogo' }).waitFor()
  for (let i = 0; i < 12; i++) await beto.getByRole('button', { name: 'Fogo' }).click({ force: true, timeout: 1000 }).catch(() => {})
  await cida.getByRole('button', { name: 'Palmas' }).click()
  assert.equal(await ana.getByRole('button', { name: 'Fogo' }).count(), 0)
  assert.equal(await beto.getByRole('button', { name: 'Pausar' }).count(), 0)
  assert.equal(await ana.getByRole('button', { name: 'Pausar' }).count(), 1)
  await beto.getByText('reações suas nesta música').waitFor()
  await snap(beto, '6-plateia'); await snap(tv, '7-tv')
  // a letra converge para o palco em poucos segundos
  let drift = NaN
  for (let i = 0; i < 40 && !(Math.abs(drift) < 0.15); i++) {
    await ana.waitForTimeout(250)
    drift = parseFloat(await ana.locator('.player-in').getAttribute('data-drift'))
  }
  assert.ok(Math.abs(drift) < 0.15, 'letra fora do tempo: ' + drift)
  console.log('diferença letra x palco (s):', drift)
  await snap(ana, '8-cantora')
  await ana.setViewportSize({ width: 740, height: 360 }); await ana.waitForTimeout(200); await snap(ana, '9-deitado'); await ana.setViewportSize({ width: 360, height: 740 })

  // regras: tentativas de trapaça direto no banco são recusadas
  const room = JSON.parse(await (await fetch(`http://127.0.0.1:9000/rooms/${code}.json?ns=demo-karaoke-default-rtdb`, { headers: { authorization: 'Bearer owner' } })).text())
  const uidOf = (n) => Object.keys(room.people).find((u) => room.people[u].name === n)
  const token = await beto.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('firebaseLocalStorageDb')
    r.onsuccess = () => { const g = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); g.onsuccess = () => ok(g.result[0].value.stsTokenManager.accessToken) }
  }))
  const tries = async (path, val, method = 'PUT') => (await fetch(`http://127.0.0.1:9000/rooms/${code}/${path}.json?ns=demo-karaoke-default-rtdb&auth=${token}`, { method, body: JSON.stringify(val) })).status
  const full = (o) => ({ fogo: 0, amor: 0, palma: 0, riso: 0, tomate: 0, ...o })
  const sid = room.now.songId
  const song = { videoId: 'teste000009', title: 'x', by: uidOf('Beto'), singer: uidOf('Beto'), status: 'queued', addedAt: 1 }
  assert.equal(await tries(`votes/${sid}/${uidOf('Beto')}`, full({ fogo: 3 })), 200, 'voto normal')
  assert.equal(await tries(`votes/${sid}/${uidOf('Beto')}`, full({ fogo: 11 })), 200, 'reações sem limite')
  assert.equal(await tries(`votes/${sid}/${uidOf('Cida')}`, full({ tomate: 1 })), 401, 'votar por outro')
  assert.equal(await tries('now/phase', 'score'), 401, 'mexer no palco')
  assert.equal(await tries('cmd/x', { type: 'skip', songId: sid }), 401, 'pular sem ser host nem cantor')
  assert.equal(await tries('meta/host', uidOf('Beto')), 401, 'virar host')
  assert.equal(await tries('stage', { uid: uidOf('Beto'), client: 'x' }), 401, 'tomar o palco')
  assert.equal(await tries(`people/${uidOf('Cida')}/name`, 'Feia'), 401, 'mudar perfil alheio')
  assert.equal(await tries('songs/ok', song), 200, 'música própria')
  assert.equal(await tries('songs/ok', null, 'DELETE'), 200, 'tirar a própria música')
  assert.equal(await tries('songs/mau', { ...song, singer: uidOf('Cida') }), 401, 'pôr alguém para cantar sem convite')
  assert.equal((await fetch(`http://127.0.0.1:9000/rooms.json?ns=demo-karaoke-default-rtdb&auth=${token}`)).status, 401, 'listar salas')

  // nota sai no fim e a próxima é da Cida
  await tv.locator('.score-n').waitFor()
  await tv.waitForTimeout(1900)
  await snap(tv, '9b-nota-tv'); await snap(beto, '9c-nota')
  // Beto: média 10; Cida: média 8; todos votaram => 9*9 + 10 = 91
  assert.equal(await tv.locator('.score-n').innerText(), '9,1')
  await cida.getByText('É a sua vez!').waitFor()
  await tv.reload() // palco recarregado no meio da festa continua
  await click(cida, 'Começar já')
  await cida.getByText('Cantando agora').waitFor()
  await cida.waitForTimeout(2500)
  await click(cida, 'Encerrar música')
  await beto.getByText('Ninguém votou nessa').waitFor()
  await click(beto, 'Ver placar geral'); await beto.getByText('Média das notas').waitFor(); await click(beto, 'Fechar')

  await click(ana, 'Festa e palco'); await snap(ana, '10-festa')
  await click(ana, 'Encerrar a festa'); await ana.locator('button.main', { hasText: 'Encerrar a festa' }).click()
  for (const p of [ana, beto, cida, tv]) await p.getByText('MVP do rolê').waitFor()
  await snap(beto, '11-resumo'); await snap(tv, '12-resumo-tv')
  const [dl] = await Promise.all([beto.waitForEvent('download'), click(beto, 'Compartilhar o resumo')])
  if (shots) await dl.saveAs(`${shots}/13-cartao.png`)
  assert.deepEqual(errors, [])
  console.log('festa completa: ok')
} finally { await b.close(); srv.close() }

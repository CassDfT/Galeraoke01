import { h, render } from 'preact'
import './style.css'
import { initRemote } from './remote.js'
import { App } from './ui.jsx'
import { connectFirebase } from './db-firebase.js'
import { createYouTubePlayer, createFakePlayer } from './player.js'
import { firebaseConfig, youtubeKey } from './config.js'
import { makeSearch } from './youtube.js'
import { cleanCode, parseYouTube } from './logic.js'

const root = document.getElementById('root')
const q = new URLSearchParams(location.search)
// ?teste só vale no próprio computador: usa os emuladores do Firebase e um player simulado
const testing = q.has('teste') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
const say = (title, text) => render(<div class="app"><main class="landing"><h1>{title}</h1><p>{text}</p></main></div>, root)

const box = (store) => ({
  get: (k) => { try { return JSON.parse(store.getItem('kg:' + k)) } catch (e) { return null } },
  set: (k, v) => { try { store.setItem('kg:' + k, JSON.stringify(v)) } catch (e) { /* modo privado */ } },
})

async function main() {
  const config = testing ? { apiKey: 'x', projectId: 'demo-karaoke', databaseURL: 'http://127.0.0.1:9000?ns=demo-karaoke-default-rtdb' } : firebaseConfig
  if (!config.apiKey) return say('Falta ligar o Firebase', 'Preencha src/config.js e gere o site de novo.')
  const saved = box(localStorage), tab = box(sessionStorage)
  // vídeo compartilhado do app do YouTube para o ícone instalado
  const shared = [q.get('url'), q.get('text'), q.get('title')].filter((x) => parseYouTube(x))[0] || ''
  // Fire TV: o aparelho só mostra o palco, então abre direto como tela
  const fireTv = /AFT[A-Z]{1,4}|Silk\//i.test(navigator.userAgent)
  const tv = q.has('tv') || fireTv
  const code = cleanCode(q.get('sala')) || (shared && saved.get('last')) || ''
  let client
  try { client = await connectFirebase(config, testing) } catch (e) {
    console.error(e)
    return say('Sem conexão com a sala', 'Confira a internet e abra a página de novo.')
  }
  let clientId = tab.get('client')
  if (!clientId) tab.set('client', (clientId = Math.random().toString(36).slice(2, 12)))
  const home = location.origin + location.pathname
  const onRoute = (x) => {
    if (x.code && !x.tv) saved.set('last', x.code)
    const p = new URLSearchParams()
    if (x.code) p.set('sala', x.code)
    if (x.tv) p.set('tv', '1')
    if (testing) p.set('teste', '1')
    history.replaceState(null, '', home + (p.toString() ? '?' + p : ''))
  }
  onRoute({ code, tv })
  const app = {
    client, clientId, saved, onRoute, fireTv,
    search: testing || youtubeKey ? makeSearch(testing ? 'teste' : youtubeKey, saved) : null, pending: { current: shared },
    linkFor: (c) => `${home}?sala=${c}`,
    makePlayer: testing ? (el, o) => createFakePlayer(el, { ...o, length: 16 }) : createYouTubePlayer,
  }
  initRemote()
  render(<App app={app} start={code ? { code, tv } : {}} />, root)
}
main()

// Gera docs/ (site para o GitHub Pages) e dist/demo.html (demonstração em um arquivo só).
import { build } from 'esbuild'
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'

const base = { bundle: true, minify: true, jsxFactory: 'h', jsxFragment: 'Fragment', target: ['chrome72', 'safari12'], charset: 'utf8', supported: { destructuring: true } }
mkdirSync('dist', { recursive: true })
await build({ ...base, entryPoints: { app: 'src/main.jsx' }, outdir: 'docs', loader: { '.woff2': 'file' }, assetNames: 'fontes/[name]' })
cpSync('public', 'docs', { recursive: true })

const out = await build({ ...base, entryPoints: { demo: 'src/demo.jsx' }, outdir: 'dist', write: false, loader: { '.woff2': 'dataurl' } })
const js = out.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/g, '<\\/script')
const css = out.outputFiles.find((f) => f.path.endsWith('.css')).text
writeFileSync('dist/demo.html', `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Karaokê da Galera</title><meta name="claude:search" content="Demonstração de um karaokê de festa com vídeo simulado. Mostra a TV e três celulares da mesma sala: fila de músicas, aviso de quem canta, letra, emojis, nota do público e resumo da noite. Visual escuro em violeta e azul, com luz na cor de quem canta e letras de videokê."><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`)

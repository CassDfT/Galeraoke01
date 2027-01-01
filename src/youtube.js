export const searchUrl = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(((q || '') + ' karaokê').trim())

/** Nome do vídeo sem gastar cota de busca. O oEmbed responde 401/403 quando o dono proíbe tocar fora do YouTube. */
export async function lookupVideo(id) {
  const page = encodeURIComponent('https://www.youtube.com/watch?v=' + id)
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + page)
    if (r.status === 401 || r.status === 403) return { blocked: true }
    if (r.ok) return { title: (await r.json()).title }
  } catch (e) { /* tenta o serviço reserva */ }
  try {
    const j = await (await fetch('https://noembed.com/embed?url=' + page)).json()
    if (j.title) return { title: j.title }
  } catch (e) { /* a pessoa escreve o nome */ }
  return {}
}

export const searchUrl = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(((q || '') + ' karaokê').trim())

const decode = (t) => t.replace(/&(amp|lt|gt|quot|#39);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[k]))

/**
 * Busca pela API oficial. São 100 buscas por dia no total, então só busca quando a pessoa pede
 * e guarda o resultado no celular. Só traz vídeos que podem tocar fora do YouTube.
 */
export function makeSearch(key, cache) {
  return async (text) => {
    const q = text.trim().toLowerCase()
    const old = cache && cache.get('busca:' + q)
    if (old) return old
    const p = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '10', relevanceLanguage: 'pt', regionCode: 'BR', q: /karaok/.test(q) ? q : q + ' karaokê', key })
    const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + p)
    const j = await r.json().catch(() => ({}))
    if (!r.ok) {
      const why = JSON.stringify(j)
      throw new Error(/quota|rateLimit/i.test(why) ? 'quota' : 'falha')
    }
    const list = (j.items || []).filter((i) => i.id && i.id.videoId).map((i) => ({
      videoId: i.id.videoId,
      title: decode(i.snippet.title),
      channel: decode(i.snippet.channelTitle),
      thumb: (i.snippet.thumbnails.default || {}).url || '',
    }))
    if (cache && list.length) cache.set('busca:' + q, list)
    return list
  }
}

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

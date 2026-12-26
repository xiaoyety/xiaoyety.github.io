const endpoint = 'https://music.163.com/api/playlist/detail?id=9134618517'

function describe(track) {
  const id = String(track.id)
  const artist = track.artists?.map(item => item.name).filter(Boolean).join(' / ')
  const album = track.album?.name
  const seconds = Math.floor(track.duration / 1000)
  if (!/^\d+$/.test(id) || !track.name || !artist || !album || !Number.isFinite(seconds))
    throw Error('Incomplete song metadata')
  const song = {id, name:track.name, artist, album, seconds}
  const image = track.album?.picUrl
  if (/^https?:\/\/p\d+\.music\.126\.net\//.test(image))
    song.cover = image.replace(/^http:/,'https:').split('?')[0] + '?param=400y400'
  return song
}

async function tracks() {
  const response = await fetch(endpoint,{signal:AbortSignal.timeout(8000)})
  if (!response.ok) throw Error('Playlist unavailable')
  const {code,result} = await response.json()
  if (code !== 200 || !Array.isArray(result?.tracks) ||
      result.trackCount !== result.tracks.length)
    throw Error('Incomplete playlist')
  return result.tracks.map(describe)
}

// 仅为曲库索引中明确列出的歌曲提供公开音频和对应歌词。
async function readCatalog() {
  const endpoint = process.env.LEAF_CATALOG_URL || 'https://pub-440d32c93fa44dec939e1943aaf6f138.r2.dev/catalog.json'
  if (!endpoint) return null
  const url = new URL(endpoint)
  if (url.protocol !== 'https:') throw Error('Expected HTTPS catalog')
  const response = await fetch(url,{signal:AbortSignal.timeout(4000),redirect:'error'})
  if (!response.ok) throw Error('Catalog unavailable')
  const entries = await response.json()
  if (!entries || typeof entries!=='object' || Array.isArray(entries)) throw Error('Invalid catalog')
  return {url,entries}
}

async function catalog(songs, source) {
  if (source === undefined) source=await readCatalog()
  if (!source) return songs
  const {url,entries}=source
  return songs.map(song => {
    const entry = entries[song.id]
    if (!entry) return song
    const result = {...song}
    if (typeof entry.audio === 'string' && entry.audio.trim()) {
      try {
        const audio = new URL(entry.audio,url)
        if (audio.protocol === 'https:' && !audio.username && !audio.password) result.stream = audio.href
      } catch { /* 单条地址错误时保留歌单 */ }
    }
    if (typeof entry.lrc === 'string' && entry.lrc.length <= 512000) result.lrc = entry.lrc
    return result
  })
}

async function playlist(req,res) {
  try {
    const [songs,source] = await Promise.all([tracks(),readCatalog().catch(()=>false)])
    const data = await catalog(songs,source)
    if(source===false) res.setHeader('X-Catalog-Status','unavailable')
    res.setHeader('Cache-Control',source===false?'no-store':'public, max-age=30, s-maxage=60, stale-while-revalidate=60')
    res.status(200).json(data)
  } catch {
    res.status(503).json({error:'Playlist unavailable'})
  }
}
module.exports = Object.assign(playlist,{tracks,catalog})

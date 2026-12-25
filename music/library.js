// 浏览器导入与本机目录共用同一匹配顺序。并列或重复占用时保留独立条目。
function pairLibrary(songs, files) {
  const key = value => (value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  const candidates = files.map(file => {
    const stem = key(file.filename.replace(/\.[^.]+$/, ''))
    const parts = stem.split(/\s+[-–—]\s+/)
    const id = stem.match(/^(\d+)(?:$|\s+-\s+)/)?.[1]
    return {file, id, title:key(file.name || parts.at(-1)),
      artist:file.artist==='未知歌手' ? '' : key(file.artist || (parts.length > 1 ? parts[0] : ''))}
  })
  const pairs = new Map()
  const available = new Set(candidates)
  function assign(matches) {
    const requests = new Map()
    for (const song of songs) {
      if (pairs.has(song)) continue
      const options = [...available].filter(item => matches(song, item))
      if (options.length !== 1) continue
      const item = options[0]
      requests.set(item, requests.has(item) ? null : song)
    }
    for (const [item,song] of requests) {
      if (!song) continue
      pairs.set(song,item.file)
      available.delete(item)
    }
  }
  assign((song,item) => item.id === String(song.id))
  assign((song,item) => !item.id && item.title === key(song.name) && item.artist === key(song.artist))
  assign((song,item) => !item.id && item.title === key(song.name) &&
    songs.filter(other=>key(other.name)===item.title).length===1 &&
    (!item.artist || !song.artist || song.artist === '网易云音乐'))
  return pairs
}
if (typeof module !== 'undefined') module.exports = pairLibrary

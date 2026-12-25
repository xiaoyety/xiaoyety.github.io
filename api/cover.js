const cache = new Map()
async function coverFor(id) {
  if (!/^\d{1,18}$/.test(id)) return null
  const cached = cache.get(id)
  if (cached?.expires > Date.now()) return cached.url
  const response = await fetch('https://music.163.com/song?id=' + id, {
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) return null
  const html = await response.text()
  const image = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1]
  if (!image) return null
  const url = new URL(image)
  if (!/^p\d+\.music\.126\.net$/.test(url.hostname)) return null
  url.protocol = 'https:'
  url.search = '?param=400y400'
  if (cache.size >= 500) cache.delete(cache.keys().next().value)
  cache.set(id,{url:url.href, expires:Date.now()+86400000})
  return url.href
}
module.exports = async (req,res) => {
  const id = new URL(req.url,'http://localhost').searchParams.get('id')
  const cover = await coverFor(id).catch(()=>null)
  if (!cover) {
    res.statusCode=404
    return res.end()
  }
  res.setHeader('Cache-Control','public, max-age=86400')
  res.writeHead(302,{Location:cover})
  res.end()
}
module.exports.coverFor = coverFor

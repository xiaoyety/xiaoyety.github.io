const storageKey = 'xiaoye.player.v23'
function readSettings() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {} }
  catch { return {} }
}
const settings = readSettings()
const modes = ['↻ 列表循环','↺ 单曲循环','⤨ 随机播放']
const trackKey = song => song.fileKey || song.id
function saveSettings() {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)) }
  catch { /* 隐私模式仍可播放 */ }
}
function rememberPosition() {
  if (!audio.src || audio.readyState < 1) return
  settings.song = trackKey(current)
  settings.position = audio.ended ? 0 : audio.currentTime
  saveSettings()
}
function restorePosition() {
  if (settings.song !== trackKey(current) || !sourceFor(current) || audio.src) return
  audio.preload = 'metadata'
  audio.src = sourceFor(current)
  audio.addEventListener('loadedmetadata', () => {
    if (settings.song === trackKey(current) && settings.position < audio.duration)
      audio.currentTime = settings.position
  }, {once:true})
}
function updatePreferences() {
  $('mode').textContent = modes[mode]
  $('vol').value = audio.volume * 100
  $('mute').textContent = audio.muted ? '静音' : '音量'
  $('lyricsToggle').setAttribute('aria-pressed', String(settings.lyrics !== false))
  $('lyrics').hidden = settings.lyrics === false || !lastText?.trim()
  Object.assign(settings,{volume:audio.volume,muted:audio.muted,mode})
  saveSettings()
}

let lines = []
let floatingWindow
function refreshFloating(){
  if (!floatingWindow || floatingWindow.closed) return
  floatingWindow.document.body.textContent = lines[activeLine]
    ? [...lines[activeLine][1]].join('\n') : current.name
}
document.getElementById('popLyrics').onclick=async()=>{
  if(floatingWindow && !floatingWindow.closed)return floatingWindow.close()
  try {
    floatingWindow=await documentPictureInPicture.requestWindow({width:480,height:128})
    floatingWindow.document.body.style.cssText='margin:0;display:grid;place-items:center;height:100vh;background:#121c31;color:#a8f6e0;font:600 20px/1.5 system-ui;text-align:center;white-space:pre-line'
    refreshFloating()
  } catch { tell('当前浏览器无法打开桌面歌词。') }
}
let activeLine = -2
let lastText
let lyricRequest
function resolveLyrics(song,text){
  lyricRequest?.abort()
  loadLyrics(text)
  if(text || !song.lyricLookup)return
  const request=new AbortController()
  lyricRequest=request
  fetch('/api/lyrics?id='+encodeURIComponent(song.id),{signal:request.signal})
    .then(response=>response.ok?response.text():'')
    .then(result=>{
      if(request.signal.aborted || song!==current || !result)return
      song.lrc=result
      loadLyrics(result)
    }).catch(()=>{})
}
function loadLyrics(text = '') {
  if (lastText === text) return
  lastText = text
  const groups = new Map()
  const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0)
  const stamp = /\[(\d+):(\d{1,2})(?:[.:](\d+))?\]/g
  for (const line of text.split(/\r?\n/)) {
    const words = line.replace(stamp,'').trim()
    if (!words) continue
    for (const [,min,sec,fraction] of line.matchAll(stamp)) {
      const time = (+min*60 + +sec)*1000 + Number((fraction || '').padEnd(3,'0').slice(0,3)) - offset
      if (!groups.has(time)) groups.set(time,new Set())
      groups.get(time).add(words)
    }
  }
  lines = [...groups].sort((a,b)=>a[0]-b[0])
  activeLine = -2
  const plain=!lines.length && !!text.trim()
  $('lyricsToggle').disabled = !lines.length && !plain
  $('lyricsToggle').textContent=lines.length || plain?'词':'暂无歌词'
  $('popLyrics').hidden = !lines.length || window!==top || !window.documentPictureInPicture
  $('lyricsToggle').title = text.trim() ? '显示或隐藏歌词' : '可同时选择同名 LRC 歌词'
  $('lyrics').hidden = (!lines.length && !plain) || settings.lyrics === false
  $('lyrics').replaceChildren(...lines.map(([,words])=>{
    const row = document.createElement('button')
    row.textContent = [...words].join('\n')
    return row
  }))
  if(plain){
    const paragraph=document.createElement('p')
    paragraph.style.whiteSpace='pre-line'
    paragraph.textContent=text
    $('lyrics').append(paragraph)
  }
  $('lyrics').scrollTop=0
  followLyrics()
  refreshFloating()
}
function followLyrics() {
  if (!lines.length) return
  let start=0, end=lines.length
  while (start < end) {
    const mid = Math.floor((start+end)/2)
    if (lines[mid][0] <= audio.currentTime*1000) start=mid+1
    else end=mid
  }
  const index=start-1
  if (index === activeLine) return
  const panel=$('lyrics')
  panel.children[activeLine]?.classList.remove('now')
  activeLine=index
  refreshFloating()
  const row=panel.children[index]
  row?.classList.add('now')
  panel.scrollTop=row ? row.offsetTop-(panel.clientHeight-row.offsetHeight)/2 : 0
}
let lastCover
function paintCover(song) {
  const src=song.cover || './HeadImg.webp'
  if (src===lastCover) return
  lastCover=src
  const disc=$('disc')
  const image=new Image()
  if(/^https:|^\/api\/cover/.test(src)){
    image.crossOrigin='anonymous'
    image.referrerPolicy='no-referrer'
  }
  image.onload=()=>{
    if (src!==lastCover) return
    const previous=disc.querySelector('img')
    image.alt=''
    disc.prepend(image)
    if(previous){
      previous.classList.add('leaving')
      setTimeout(()=>previous.remove(),650)
    }
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=32
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0,32,32)
    try {
      const pixels=ctx.getImageData(0,0,32,32).data
      const buckets=new Map()
      for(let i=0;i<pixels.length;i+=4){
        const [r,g,b,a]=pixels.subarray(i,i+4)
        const hi=Math.max(r,g,b), lo=Math.min(r,g,b)
        if(a<128 || hi<45 || lo>225) continue
        const key=(r>>5)*64+(g>>5)*8+(b>>5)
        const bucket=buckets.get(key)||{score:0}
        bucket.score+=hi-lo+8
        bucket.rgb=[r,g,b]
        buckets.set(key,bucket)
      }
      const color=[...buckets.values()].sort((a,b)=>b.score-a.score)[0]
      document.body.style.setProperty('--cover',color?'rgb('+color.rgb.join(',')+')':'#54899b')
    } catch { document.body.style.removeProperty('--cover') }
  }
  image.onerror=()=>{
    if(src===lastCover && song.cover)paintCover({})
  }
  image.src=src
}


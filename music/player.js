const $=id=>document.getElementById(id),audio=new Audio(),embed=location.search.includes('embed'),fmt=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
let tracks=snapshot,current=tracks[0],mode=0,live=false
const sourceFor=t=>links[t.id]||t.local||t.stream
// 用户选择的文件仅使用当前标签页的 Blob URL，刷新公开歌单时保留。
let picked=[]
let catalogue=snapshot
const savedCovers=new Map(snapshot.map(song=>[song.id,song.cover]))
function withCover(song){
 if(song.cover || !/^\d+$/.test(song.id))return song
 const cover=savedCovers.get(song.id) ||
   (location.protocol!=='file:' ? '/api/cover?id='+song.id : null)
 return {...song,cover}
}
let importVersion=0
const lyricFiles=new Map()
const normalizeName=name=>name.normalize('NFKC').trim().toLowerCase()
function mergeLibrary(){
 const pairs=pairLibrary(catalogue.filter(t=>!t.previewOnly),picked)
 const matched=new Set(pairs.values())
 const combined=catalogue.filter(song=>!song.previewOnly ||
   !picked.some(file=>song.id==='local:'+file.filename)).map(song=>{
   const file=pairs.get(song)
   if(!file)return song
   return {...song,...file,id:song.id,previewOnly:false,seconds:file.seconds||song.seconds,
     album:file.album==='未知专辑'?song.album:file.album}
 })
 return [...combined,...picked.filter(file=>!matched.has(file))]
}
function lyricText(song){
 const keys=[song.filename?.replace(/\.[^.]+$/,''),song.id,song.artist+' - '+song.name,song.name]
 for(const base of keys.filter(Boolean)){
   const text=['.lrc','.zh.lrc'].map(ext=>lyricFiles.get(normalizeName(base+ext))).filter(Boolean)
   if(text.length)return text.join('\n')
 }
 return song.lrc
}
$('pick').onclick=$('shortImport').onclick=()=>$('files').click()
$('files').onchange=async()=>{
 const version=++importVersion
 const selected=Array.from($('files').files)
 const lyrics=selected.filter(f=>/\.lrc$/i.test(f.name)&&f.size<=512000)
 const files=selected.filter(f=>/\.mp3$/i.test(f.name))
 $('files').value=''
 for(const file of lyrics){
   const text=await file.text()
   if(version!==importVersion)return
   lyricFiles.set(normalizeName(file.name),text)
 }
 if(!files.length){
   draw()
   if(!lines.length)tell('请选择与当前音频同名的 LRC 歌词。')
   return
 }
 const batch=[]
 for(const file of files){
   const stem=file.name.slice(0,-4),parts=stem.split(' - ')
   let meta={tags:{}}
   try{
     const head=new Uint8Array(await file.slice(0,10).arrayBuffer())
     if(head[0]===73&&head[1]===68&&head[2]===51){
       const size=ID3.syncSize(head.subarray(6,10))
       if(size<=12*1024*1024)meta=ID3.parse(new Uint8Array(await file.slice(0,size+80).arrayBuffer()))
     }
   }catch{ /* 标签异常时仍可尝试浏览器原生播放 */ }
   if(version!==importVersion){
     for(const item of batch)release(item)
     return
   }
   const local=URL.createObjectURL(file)
   const item={id:local,local,filename:file.name,fileKey:file.name+"|"+file.size+"|"+file.lastModified,previewOnly:true,seconds:0,album:'未知专辑',
   name:parts.length>1?parts.slice(1).join(' - '):stem,artist:parts.length>1?parts[0]:'未知歌手',...meta.tags}
   if(meta.cover)item.cover=URL.createObjectURL(new Blob([meta.cover.data],{type:meta.cover.type}))
   batch.push(item)
 }
 const old=picked
 picked=batch
 document.querySelector('article').classList.remove('empty')
 tracks=mergeLibrary()
 const selectedTrack=tracks.find(t=>trackKey(t)===settings.song && t.fileKey) ||
   tracks.find(t=>t.local===batch[0].local)
 choose(selectedTrack,false)
 restorePosition()
 old.forEach(release)
 if(embed)toggle(true)
}
function release(item){
 URL.revokeObjectURL(item.local)
 if(item.cover)URL.revokeObjectURL(item.cover)
}
audio.volume=settings.volume ?? .65
audio.muted=settings.muted ?? false
mode=settings.mode ?? 0
updatePreferences()
$('lyricsToggle').onclick=()=>{
 settings.lyrics=settings.lyrics===false
 updatePreferences()
 activeLine=-2
 followLyrics()
}
$('lyrics').onclick=e=>{
 const index=Array.from($('lyrics').children).indexOf(e.target)
 if(!lines[index] || !sourceFor(current))return
 if(!audio.src)audio.src=sourceFor(current)
 audio.currentTime=Math.max(0,lines[index][0]/1000)
 play()
}
window.addEventListener('pagehide',rememberPosition)
audio.addEventListener('pause',rememberPosition)
audio.addEventListener('seeked',rememberPosition)
let lastSave=0
audio.addEventListener('timeupdate',()=>{
 followLyrics()
 if(!audio.paused && Date.now()-lastSave>2000){
   lastSave=Date.now()
   rememberPosition()
 }
})
const cloud=$('cloud')
let limit=480, panelVisible=!embed
function closeCloud(){
 if(cloud.hidden)return
 cloud.hidden=true
 cloud.removeAttribute('src')
 $('online').textContent='网易云播放'
 $('online').setAttribute('aria-expanded','false')
}
function openCloud(songId){
 audio.pause()
 toggle(true)
 const height=songId?66:Math.min(300,limit-72)
 const params=new URLSearchParams({type:songId?2:0,id:songId||'9134618517',auto:0,height})
 cloud.height=height+20
 cloud.src='https://music.163.com/outchain/player?'+params
 cloud.hidden=false
 $('online').textContent='返回唱片 ×'
 $('online').setAttribute('aria-expanded','true')
}
$('online').onclick=()=>cloud.hidden?openCloud():closeCloud()
document.body.classList.toggle('embed',embed)
const toggle=hide=>{
 $('list').style.display=hide?'none':'block'
 $('menu').setAttribute('aria-expanded',String(!hide))
}
if(embed){
 function resize(){
   const panel=document.querySelector('article')
   const spare=limit-panel.offsetHeight+$('lyrics').offsetHeight-8
   document.body.style.setProperty('--lyric-height',Math.max(0,Math.min(54,spare))+'px')
   const base=Math.ceil(document.querySelector('article').getBoundingClientRect().height)
   document.body.style.setProperty('--available',Math.max(0,Math.min(248,limit-base))+'px')
   const height=Math.ceil(document.querySelector('main').getBoundingClientRect().height)
   parent.postMessage({type:'leaf:size',base,height},'*')
 }
 const observer=new ResizeObserver(resize)
 observer.observe(document.querySelector('main'))
 observer.observe(document.querySelector('article'))
 window.addEventListener('message',e=>{
   if(e.source===parent&&e.data?.type==='leaf:space'&&Number.isFinite(e.data.height)){
     limit=e.data.height;resize()
     const opening=!panelVisible && e.data.open===true
     panelVisible=e.data.open===true
     if(opening && live && !audio.src && cloud.hidden){restorePosition();warmCurrent()}
   }
 })
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape')parent.postMessage({type:'leaf:close'},'*')
 })
}
toggle(embed)
$('menu').onclick=()=>{
 closeCloud()
 toggle($('list').style.display!=='none')
}
function tell(msg){$('status').textContent=msg}
function clock(){
 let d=Number.isFinite(audio.duration)?audio.duration:current.seconds
 $('clock').textContent=fmt(audio.currentTime||0)+' / '+(d?fmt(d):'--:--')
 $('seek').value=d?audio.currentTime*1000/d:0
}
function draw(){
 for(let key of ['name','artist','album'])$(key).textContent=$(key).title=current[key]
 paintCover(current)
 resolveLyrics(current,lyricText(current))
 const meta=$('metadata')
 meta.replaceChildren()
 if(!embed && current.local){
   for(const [key,label] of Object.entries({name:'曲名',artist:'歌手',album:'专辑',albumArtist:'专辑艺人',composer:'作曲',genre:'流派',year:'发行日期',disc:'碟号',track:'音轨'})){
     if(!current[key])continue
     const dt=document.createElement('dt'),dd=document.createElement('dd')
     dt.textContent=label;dd.textContent=current[key];meta.append(dt,dd)
   }
 }
 $('source').href='https://music.163.com/song?id='+current.id
 if(current.previewOnly)$('source').removeAttribute('href')
 const external=!sourceFor(current)
 $('disc').classList.toggle('external',external)
 $('disc').title=external?'打开网易云单曲播放器':'播放或暂停'
 $('seek').disabled=$('vol').disabled=$('mute').disabled=external
 $('disc').setAttribute('aria-label',$('disc').title)
 $('source').textContent=current.previewOnly?'仅本机':'网易云 ↗'
 const list=$('list')
 const directCount=tracks.filter(sourceFor).length
 if(!directCount || directCount===tracks.length)list.classList.remove('only-direct')
 const filter=document.createElement('button')
 filter.className='track-filter'
 filter.hidden=!directCount || directCount===tracks.length
 function labelFilter(){
   const only=list.classList.contains('only-direct')
   filter.setAttribute('aria-pressed',String(only))
   filter.textContent=only?'显示全部 · '+tracks.length+' 首':'只看可播放 · '+directCount+' 首'
 }
 labelFilter()
 filter.onclick=()=>{
   list.classList.toggle('only-direct')
   labelFilter()
   list.scrollTop=0
 }
 list.replaceChildren(filter,...tracks.map((t,i)=>{
 let row=document.createElement('section'),btn=document.createElement('button'),a=document.createElement('a')
 row.classList.toggle('active',t.id===current.id)
 btn.innerHTML='<em></em><small></small>'
 btn.firstChild.textContent=t.name
 btn.lastChild.textContent=t.artist+(t.seconds?' · '+fmt(t.seconds):'')
 btn.onclick=()=>{choose(t,Boolean(sourceFor(t)));if(embed)toggle(true)}
 a.href='#disc';a.textContent=sourceFor(t)?'▶ 播放':'网易云'
 a.onclick=e=>{e.preventDefault();choose(t,true);if(embed)toggle(true)}
 if(t.previewOnly){a.removeAttribute('href');a.textContent='仅本机'}
 const number=document.createElement('span')
 number.className='track-number'
 number.textContent=String(i+1).padStart(2,'0')
 let cover=number
 if(t.cover){
   cover=document.createElement('img')
   cover.alt=''
   cover.loading='lazy'
   cover.onerror=()=>cover.replaceWith(number)
   cover.src=t.cover
 }
 row.classList.toggle('direct',!!sourceFor(t));row.append(cover,btn,a);return row
 }))
 clock()
 const extra=tracks.filter(t=>t.previewOnly).length
 tell((live?'已同步':'歌单快照')+' · '+(tracks.length-extra)+' 首'+(extra?' + 本机 '+extra+' 首':'')+' · '+tracks.filter(sourceFor).length+' 首可直接播放')
}
// 只为独立页面当前曲目预热，收起的首页播放器不额外请求音频。
let warming=false
function warmCurrent(){
 if(!panelVisible || !current.stream || sourceFor(current)!==current.stream ||
    !audio.paused || !cloud.hidden || document.hidden || navigator.connection?.saveData)return
 warming=true
 audio.preload='auto'
 if(!audio.src)audio.src=current.stream
}
function choose(t,start){
 warming=false
 closeCloud()
 pendingPlay=null
 audio.pause();audio.removeAttribute('src');audio.load();current=t;$('url').value='';draw()
 if(start)play()
 else warmCurrent()
}
const failedSources=new Set()
audio.addEventListener('playing',()=>failedSources.clear())
audio.addEventListener('error',()=>{
 if(!audio.src || !audio.error || !cloud.hidden)return
 if(warming && audio.paused){
   warming=false
   audio.removeAttribute('src')
   audio.load()
   return
 }
 failedSources.add(audio.src)
 const index=tracks.indexOf(current)
 const ordered=tracks.slice(index+1).concat(tracks.slice(0,index))
 const next=ordered.find(t=>sourceFor(t)&&!failedSources.has(new URL(sourceFor(t),location.href).href))
 if(next)choose(next,true)
 else tell('没有可继续播放的音源，请检查文件或链接。')
})
function play(){
 warming=false
 let url=sourceFor(current)
 if(!url && !live && syncing){
   pendingPlay=current.id
   tell('正在加载歌单…')
   return
 }
 if(!url)return openCloud(current.id)
 closeCloud()
 if(audio.src!==new URL(url,location.href).href)audio.src=url
 audio.play().catch(e=>{if(e.name!=='AbortError')tell('无法播放，请检查直链权限和音频格式。')})
}
$('disc').onclick=()=>audio.paused?play():audio.pause()
audio.onplay=audio.onpause=()=>{$('disc').classList.toggle('on',!audio.paused);$('disc').querySelector('b').textContent=audio.paused?'▶':'Ⅱ'}
audio.ontimeupdate=audio.onloadedmetadata=clock
$('seek').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*e.target.value/1000}
$('vol').oninput=e=>{audio.volume=e.target.value/100;audio.muted=false;updatePreferences()}
$('mute').onclick=()=>{audio.muted=!audio.muted;updatePreferences()}
$('mode').onclick=()=>{mode=(mode+1)%3;updatePreferences()}
function step(delta,auto=false){
 let pool=tracks.filter(sourceFor)
 if(!pool.length)pool=tracks
 if(!pool.includes(current))return choose(delta>0?pool[0]:pool.at(-1),auto||!audio.paused)
 if(!pool.length)return
 let offset=mode===2&&pool.length>1?1+Math.floor(Math.random()*(pool.length-1)):delta
 choose(pool[(pool.indexOf(current)+offset+pool.length)%pool.length],auto||!audio.paused)
}
audio.onended=()=>mode===1?play():step(1,true)
$('first').onclick=()=>choose(tracks.find(sourceFor)||tracks[0],!audio.paused)
$('last').onclick=()=>choose(tracks.filter(sourceFor).at(-1)||tracks.at(-1),!audio.paused)
$('next').onclick=()=>step(1)
$('prev').onclick=()=>step(-1)
document.querySelector('form').onsubmit=e=>{
 e.preventDefault();let u=new URL($('url').value)
 if(u.protocol!=='https:'||u.username||u.password)return tell('请使用不含账号密码的 HTTPS 地址。')
 links[current.id]=u.href;draw();play()
}
let syncing=false,pendingPlay=null
draw()
async function sync(){
 if(syncing)return
 syncing=true
 try{
   const response=await fetch('/api/playlist')
   const data=await response.json()
   if(!response.ok || !Array.isArray(data))throw Error()
   if(response.headers.get('X-Playlist-Source')==='snapshot' && live){
     tell('同步暂不可用，保留上次歌单。')
     return
   }
   if(live && response.headers.get('X-Catalog-Status')==='unavailable'){
     tell('曲库暂不可用，保留上次歌单。')
     return
   }
   catalogue=data.map(withCover)
   const combined=mergeLibrary()
   const empty=!combined.length
   document.querySelector('article').classList.toggle('empty',empty)
   if(empty){
     closeCloud()
     audio.pause()
     audio.removeAttribute('src')
     audio.load()
     tracks=[]
     current={id:null}
     $('metadata').replaceChildren()
     $('list').replaceChildren()
     loadLyrics('')
     tell('网站歌单暂无歌曲')
     return
   }
   const initial=!live&&!audio.src&&current===snapshot[0]&&cloud.hidden
   let next=combined.find(t=>t.id===current.id || (t.fileKey&&t.fileKey===current.fileKey))
   if(initial){
     next=combined.find(t=>trackKey(t)===settings.song) || combined.find(sourceFor) || next
   }
   tracks=combined
   live=response.headers.get('X-Playlist-Source')!=='snapshot'
   if(!next || (audio.src && sourceFor(next)!==sourceFor(current)))choose(next||tracks[0],false)
   else{current=next;draw()}
   if(initial && panelVisible){restorePosition();warmCurrent()}
   if(pendingPlay===current.id && sourceFor(current) && panelVisible && cloud.hidden)play()
   if(response.headers.get('X-Catalog-Status')==='unavailable')tell('曲库暂不可用，已保留网站歌单。')
 }catch{tell('同步暂不可用，保留上次歌单。')}
 finally{syncing=false;pendingPlay=null}
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden && location.protocol!=='file:')sync()
})
if(location.protocol!=='file:'){sync();setInterval(sync,300000)}



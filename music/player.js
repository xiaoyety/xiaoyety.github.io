const $=id=>document.getElementById(id),audio=new Audio(),embed=location.search.includes('embed'),fmt=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
let tracks=snapshot,current=tracks[0],mode=0,live=false
const sourceFor=t=>links[t.id]||t.local
// 用户选择的文件仅使用当前标签页的 Blob URL，刷新公开歌单时保留。
let picked=[]
$('pick').onclick=$('shortImport').onclick=()=>$('files').click()
$('files').onchange=async()=>{
 const files=Array.from($('files').files).filter(f=>/\.mp3$/i.test(f.name))
 $('files').value=''
 if(!files.length)return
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
   const local=URL.createObjectURL(file)
   const item={id:local,local,previewOnly:true,seconds:0,album:'未知专辑',
     name:parts.length>1?parts.slice(1).join(' - '):stem,artist:parts.length>1?parts[0]:'未知歌手',...meta.tags}
   if(meta.cover)item.cover=URL.createObjectURL(new Blob([meta.cover.data],{type:meta.cover.type}))
   batch.push(item)
 }
 const old=picked
 tracks=[...batch,...tracks.filter(t=>!old.includes(t))]
 picked=batch
 choose(batch[0],false)
 for(const t of old){URL.revokeObjectURL(t.local);if(t.cover)URL.revokeObjectURL(t.cover)}
 if(embed)toggle(true)
}
audio.volume=.65
document.body.classList.toggle('embed',embed)
const toggle=hide=>{
 $('list').style.display=hide?'none':'block'
 $('menu').setAttribute('aria-expanded',String(!hide))
}
if(embed){
 let limit=480
 function resize(){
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
   }
 })
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape')parent.postMessage({type:'leaf:close'},'*')
 })
}
toggle(embed)
$('menu').onclick=()=>toggle($('list').style.display!=='none')
function tell(msg){$('status').textContent=msg}
function clock(){
 let d=Number.isFinite(audio.duration)?audio.duration:current.seconds
 $('clock').textContent=fmt(audio.currentTime||0)+' / '+(d?fmt(d):'--:--')
 $('seek').value=d?audio.currentTime*1000/d:0
}
function draw(){
 for(let key of ['name','artist','album'])$(key).textContent=$(key).title=current[key]
 // 切歌时立即替换图片，缺图时恢复默认头像。
 const disc=$('disc')
 if(current.cover)disc.style.setProperty('--art','url("'+current.cover+'")')
 else disc.style.removeProperty('--art')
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
 $('disc').title=external?'当前仅展示曲目，点击查看歌单':'播放或暂停'
 $('disc').setAttribute('aria-label',$('disc').title)
 $('source').textContent=current.previewOnly?'仅本机':'网易云 ↗'
 $('list').replaceChildren(...tracks.map((t,i)=>{
 let row=document.createElement('section'),btn=document.createElement('button'),a=document.createElement('a')
 row.classList.toggle('active',t.id===current.id)
 btn.innerHTML='<em></em><small></small>'
 btn.firstChild.textContent=String(i+1).padStart(2,'0')+'　'+t.name
 btn.lastChild.textContent=(sourceFor(t)?'▶ 站内播放':'仅展示')+' · '+t.artist+(t.seconds?' · '+fmt(t.seconds):'')
 btn.onclick=()=>{choose(t,Boolean(sourceFor(t)));if(embed)toggle(true)}
 a.href='https://music.163.com/song?id='+t.id;a.target='_blank';a.rel='noopener';a.textContent='网易云 ↗'
 if(t.previewOnly){a.removeAttribute('href');a.textContent='仅本机'}
 const cover=document.createElement('img')
 cover.alt='';cover.loading='lazy'
 cover.onerror=()=>{cover.onerror=null;cover.src='./HeadImg.webp'}
 cover.src=t.cover||'./HeadImg.webp'
 row.append(cover,btn,a);return row
 }))
 clock()
 const extra=tracks.filter(t=>t.previewOnly).length
 tell((live?'已同步':'本地快照')+' · '+(tracks.length-extra)+' 首'+(extra?' + 本机 '+extra+' 首':'')+'　'+tracks.filter(sourceFor).length+' 首可播放')
}
function choose(t,start){
 audio.pause();audio.removeAttribute('src');audio.load();current=t;$('url').value='';draw()
 if(start)play()
}
function play(){
 let url=sourceFor(current)
 if(!url){toggle(false);return tell('这首歌暂时只有曲目信息。')}
 if(audio.src!==new URL(url,location.href).href)audio.src=url
 audio.play().catch(e=>{if(e.name!=='AbortError')tell('无法播放，请检查直链权限和音频格式。')})
}
$('disc').onclick=()=>audio.paused?play():audio.pause()
audio.onplay=audio.onpause=()=>{$('disc').classList.toggle('on',!audio.paused);$('disc').firstChild.textContent=audio.paused?'▶':'Ⅱ'}
audio.ontimeupdate=audio.onloadedmetadata=clock
$('seek').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*e.target.value/1000}
$('vol').oninput=e=>audio.volume=e.target.value/100
$('mute').onclick=()=>{audio.muted=!audio.muted;$('mute').textContent=audio.muted?'静音':'音量'}
$('mode').onclick=()=>{$('mode').textContent=['↻ 列表循环','↺ 单曲循环','⤨ 随机播放'][mode=(mode+1)%3]}
function step(delta,auto=false){
 let pool=(auto||!audio.paused)?tracks.filter(sourceFor):tracks
 if(!pool.length)return
 let offset=mode===2&&pool.length>1?1+Math.floor(Math.random()*(pool.length-1)):delta
 choose(pool[(pool.indexOf(current)+offset+pool.length)%pool.length],auto||!audio.paused)
}
audio.onended=()=>mode===1?play():step(1,true)
$('first').onclick=()=>choose(tracks[0],!audio.paused)
$('last').onclick=()=>choose(tracks.at(-1),!audio.paused)
$('next').onclick=()=>step(1)
$('prev').onclick=()=>step(-1)
document.querySelector('form').onsubmit=e=>{
 e.preventDefault();let u=new URL($('url').value)
 if(u.protocol!=='https:'||u.username||u.password)return tell('请使用不含账号密码的 HTTPS 地址。')
 links[current.id]=u.href;draw();play()
}
draw()
async function sync(){
 try{
 let data=await (await fetch('/api/playlist')).json()
 if(!Array.isArray(data)||!data.length)throw Error()
 data=[...picked,...data]
 let next=data.find(t=>t.id===current.id)
 if(!live&&!audio.src&&current===snapshot[0]&&!sourceFor(next||current))
   next=data.find(sourceFor)||next
 tracks=data;live=true
 if(!next)choose(data[0],false)
 else{current=next;draw()}
 }catch{tell('同步暂不可用，保留上次歌单。')}
}
if(location.protocol!=='file:'){sync();setInterval(sync,300000)}


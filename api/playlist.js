const info={
1974910967:['安月名莉子','かたち',212],439076801:['STARSET','Monster',256],32098384:['Foxtail-Grass Studio','ゆきどけアリア',159],1321427948:['ちぇあ','最凶最悪の華言葉',335],837504:['シロネコビート','花鳥弦乐祭',238],29922930:['凋叶棕','奉',189],413077162:['Melodic Taste','秘封のシンフォニック・スイート',296]}
async function tracks(){
 const r=await fetch('https://music.163.com/playlist?id=9134618517',{signal:AbortSignal.timeout(9000)})
 if(!r.ok)throw Error(r.status)
 const html=await r.text(),ul=html.match(/<ul class="f-hide">([\s\S]*?)<\/ul>/)
 if(!ul)throw Error('No public list')
 const list=Array.from(ul[1].matchAll(/<a href="\/song\?id=(\d+)">([^<]+)<\/a>/g),([_,id,name])=>{
 let [artist,album,seconds]=info[id]||['网易云音乐','网站歌单',0]
 return {id,name:name.replaceAll('&amp;','&'),artist,album,seconds}
 })
 if(!list.length)throw Error('Empty response')
 return list
}
// 线上接口只同步公开的列表信息，不读取服务器音频目录。
module.exports=async(req,res)=>{
 try{
   const list=await tracks()
   res.setHeader('Cache-Control','public,s-maxage=120')
   res.status(200).json(list)
 }catch{res.status(503).json({error:'Playlist unavailable'})}
}

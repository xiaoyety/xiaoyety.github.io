// 浏览器与本机服务使用同一套 ID3v2.3 / v2.4 读取逻辑。
const ID3=(()=>{
const ascii=(b,start,end)=>String.fromCharCode(...b.subarray(start,end))
const uint=(b,i)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(i)
const fields = {
  TIT2:'name', TPE1:'artist', TALB:'album', TPE2:'albumArtist', TCON:'genre',
  TYER:'year', TDRC:'year', TRCK:'track', TPOS:'disc', TCOM:'composer'
}
const syncSize = b => b.reduce((n,v)=>n*128+(v&127),0)
function decode(b) {
  if (b.length<2 || b[0]>3) return ''
  const enc=['windows-1252','utf-16le','utf-16be','utf-8'][b[0]]
  const codec=b[0]===1 && b[1]===254 && b[2]===255?'utf-16be':enc
  return new TextDecoder(codec).decode(b.subarray(1,4097)).split('\0')
    .map(x=>x.trim()).filter(Boolean).join(' / ')
}
function embeddedLyrics(b) {
  const encoding=['windows-1252','utf-16le','utf-16be','utf-8'][b[0]]
  if(!encoding || b.length<6 || b.length>512000)return ''
  const width=b[0]===1||b[0]===2?2:1
  let pos=4
  while(pos<b.length && (b[pos] || (width===2 && b[pos+1])))pos+=width
  pos+=width
  const bigEndian=b[0]===1 && (b[pos]===254 || (b[pos]!==255 && b[4]===254))
  return new TextDecoder(bigEndian?'utf-16be':encoding).decode(b.subarray(pos)).replace(/\0/g,'').trim()
}
function picture(b) {
  const end=b.indexOf(0,1)
  if(end<2 || end>80)return
  const wide=b[0]===1||b[0]===2
  let i=end+2
  while(i<b.length && (b[i]!==0 || (wide&&b[i+1]!==0)))i+=wide?2:1
  const data=b.subarray(i+(wide?2:1))
  // 不信任声明的 MIME，也不加载外链或 SVG。
  let type
  if(data[0]===255 && data[1]===216 && data[2]===255)type='image/jpeg'
  else if([137,80,78,71,13,10,26,10].every((v,i)=>data[i]===v))type='image/png'
  else if(ascii(data,0,4)==='RIFF'&&ascii(data,8,12)==='WEBP')type='image/webp'
  if(type)return {type,data,front:b[end+1]===3}
}
function parse(b) {
  const tags={}
  let cover
  const v=b[3]
  if(ascii(b,0,3)!=='ID3'||![3,4].includes(v))return {tags}
  const end=Math.min(b.length,10+syncSize(b.subarray(6,10)))
  let i=10
  if((b[5]&64)&&end>=14)i+=v===4?syncSize(b.subarray(10,14)):4+uint(b,10)
  while(i+10<=end){
    const id=ascii(b,i,i+4)
    if(!/^[A-Z0-9]{4}$/.test(id))break
    const len=v===4?syncSize(b.subarray(i+4,i+8)):uint(b,i+4)
    const flags=b[i+9]
    i+=10
    if(!len||i+len>end)break
    let value=b.subarray(i,i+len)
    i+=len
    if(flags&(v===3?0xe0:0x4c))continue
    if(v===4 && (flags&1))value=value.subarray(4)
    if((b[5]&128)||(v===4&&(flags&2)))value=value.filter((x,j)=>x!==0||value[j-1]!==255)
    if(fields[id]){
      const text=decode(value)
      if(text)tags[fields[id]]=text
    }else if(id==='USLT'){
      const text=embeddedLyrics(value)
      if(text && (!tags.lrc || /\[\d+:\d+/.test(text)))tags.lrc=text
    }else if(id==='APIC'&&!cover?.front){
      const img=picture(value)
      if(img && (!cover||img.front))cover=img
    }
  }
  // Xing / Info 首帧中的 MPEG Layer III 总帧数。
  const h=b[end+1],version=(h>>3)&3
  const rate=[44100,48000,32000][(b[end+2]>>2)&3]/(version===3?1:version===2?2:4)
  const mono=(b[end+3]>>6)===3
  const pos=end+4+(version===3?(mono?17:32):(mono?9:17))
  if(rate && b[end]===255 && (h&6)===2 && pos+12<=b.length &&
    ['Xing','Info'].includes(ascii(b,pos,pos+4)) && (b[pos+7]&1)){
    const duration=uint(b,pos+8)*(version===3?1152:576)/rate
    if(duration>0&&duration<86400)tags.seconds=Math.floor(duration)
  }
  return {tags,cover}
}

return {parse,syncSize}
})()
if(typeof module!=='undefined')module.exports=ID3

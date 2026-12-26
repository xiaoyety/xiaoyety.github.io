// 以脚本地址为基准，允许博客和播放器分别部署。
(() => {
  const url = new URL('/music?embed', document.currentScript.src)
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', mount, {once:true})
  } else mount()
  function mount(){
  if (document.getElementById('xiaoye-dock')) return
  const dock = document.createElement('div')
  dock.id = 'xiaoye-dock'
  const root = dock.attachShadow({mode:'open'})
  root.innerHTML = `
    <style>
    :host {
      --edge:32px; --gap:max(14px,env(safe-area-inset-bottom));
      position:fixed; bottom:var(--gap); left:0; z-index:1200;
      width:min(380px,calc(100vw - var(--edge) - 6px));
      display:block; height:var(--panel,236px);
      transform:translateX(-100%); transition:transform 800ms cubic-bezier(.42,0,.3,1);
      pointer-events:none;
    }
    :host([open]){transform:translateX(0);transition:transform 900ms cubic-bezier(.32,0,.23,1)}
    iframe{position:absolute;bottom:0;left:0;border:0;width:100%;height:100%;
      border-radius:0 14px 14px 0;box-shadow:0 8px 32px #0b142f40;
      opacity:0;transition:opacity 800ms ease-in;pointer-events:none}
    :host([open]) iframe{opacity:1;transition-timing-function:ease-out;pointer-events:auto}
    button{position:absolute;left:100%;top:12px;display:grid;place-items:center;
      width:var(--edge);height:64px;padding:0;cursor:pointer;pointer-events:auto;
      background:rgba(49,49,62,.36);color:white;backdrop-filter:blur(18px);
      border:1px solid #ffffff66;border-left:none;border-radius:0 10px 10px 0;
      box-shadow:2px 4px 12px #10122b21;transition:background .25s,color .25s}
    svg{transition:transform 650ms ease-in-out}
    :host([open]) svg{transform:rotate(180deg)}
    :host([open]) button{color:#26384e;background:#e7f7f6cc}
    button:hover{color:#ff724a;background:#fff}
    button:focus-visible{outline:3px solid #f79566;outline-offset:-3px}
    @media(pointer:coarse){:host{--edge:40px}}
    @media(prefers-reduced-motion:reduce){:host,:host([open]),button,iframe,svg{transition:none}}
    </style>
    <button aria-label="展开音乐播放器" aria-expanded="false" aria-controls="music">
      <svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true"><path d="M6 4l8 8-8 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg>
    </button>
    <iframe id="music" title="叶の音乐" inert></iframe>`
  const button=root.querySelector('button'), frame=root.querySelector('iframe')
  let timer, hover, open=false
  function setOpen(value){
    clearTimeout(timer)
    clearTimeout(hover)
    open=value
    dock.toggleAttribute('open',open)
    frame.inert=!open
    measure()
    button.setAttribute('aria-expanded',String(open))
    button.setAttribute('aria-label',open?'收起音乐播放器':'展开音乐播放器')
  }
  // 延迟响应悬停，避免单击箭头时刚打开就收起。
  button.onpointerenter=e=>{
    clearTimeout(timer)
    if(!open && e.pointerType==='mouse') hover=setTimeout(()=>setOpen(true),180)
  }
  dock.onpointerenter=()=>clearTimeout(timer)
  dock.onpointerleave=e=>{
    clearTimeout(hover)
    if(open && e.pointerType==='mouse') timer=setTimeout(()=>setOpen(false),900)
  }
  button.onclick=()=>setOpen(!open)
  document.addEventListener('pointerdown',e=>{if(open&&!e.composedPath().includes(dock))setOpen(false)})
  document.addEventListener('keydown',e=>{if(open&&e.key==='Escape')setOpen(false)})
  // 只接受本播放器报告的高度。歌单向上展开，面板和开关不移动。
  function measure(){
    frame.contentWindow.postMessage({type:'leaf:space',height:innerHeight-36,open},'*')
  }
  window.addEventListener('message',e=>{
    if(e.source!==frame.contentWindow||(url.protocol!=='file:'&&e.origin!==url.origin))return
    const {type,base,height}=e.data||{}
    if(type==='leaf:close'){setOpen(false);button.focus()}
    if(type!=='leaf:size'||!Number.isFinite(height)||!Number.isFinite(base))return
    dock.style.setProperty('--panel',Math.min(base,innerHeight)+'px')
    frame.style.height=Math.min(height,innerHeight-16)+'px'
  })
  frame.onload=measure
  window.addEventListener('resize',measure)
  frame.src=url.href
  document.body.append(dock)
  }
})()


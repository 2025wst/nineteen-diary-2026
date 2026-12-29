(()=>{
 const code=new URLSearchParams(location.hash.slice(1)).get('invite')||''
 const post=data=>fetch('/api/visits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true,referrerPolicy:'no-referrer'})
 const id=()=>crypto.randomUUID().replaceAll('-','')
 let visit=null,mask=0,last=0,elapsed=0,seq=0,visible=false
 function tick(on=!document.hidden){
  if(!visit)return
  const t=performance.now()
  if(visible)elapsed+=Math.min(30000,t-last)
  last=t;visible=on
  post({...visit,op:'visit',mask,visible,seconds:Math.floor(elapsed/1000),seq:++seq}).catch(()=>{})
 }
 document.addEventListener('visibilitychange',()=>tick())
 addEventListener('pagehide',()=>tick(false))
 addEventListener('pageshow',()=>tick())
 setInterval(()=>{if(visible)tick()},20000)
 addEventListener('diary-progress',e=>{const old=mask;mask|=e.detail;if(mask!==old)tick()})
 async function init(){
 const r=await post({op:'ready',code});if(!r.ok)return
 const {ready,invite}=await r.json();if(!ready)return
 const d=document.createElement('dialog')
 d.style.cssText='background:#fffaeb;color:#513925;border:1px solid #d7bc96;padding:22px;border-radius:18px;width:min(86vw,360px);box-sizing:border-box;font:15px/1.75 system-ui;text-align:left;box-shadow:0 12px 55px #3e1e183d'
 d.innerHTML='<strong style="font: bold 21px serif">'+(invite?'一封专属邀请':'翻开之前')+'</strong><p style="margin:10px 0 14px">'+(invite?'同意后，作者会看到这条邀请链接的打开次数、访问时间和前台停留时长。':'愿意让作者了解这本手记的阅读情况吗？')+' 同意后用随机浏览器编号统计人数、完成章节和前台时长，展示近 30 天数据。可拒绝，不影响阅读。</p>'+(invite?'<input aria-label="自愿署名" placeholder="自愿署名，留空即匿名" maxlength="16" style="width:100%;box-sizing:border-box;font:16px system-ui;background:white;padding:10px;border:1px solid #d9c9ab;border-radius:9px;margin-bottom:14px">':'')+'<div style="display:flex;gap:10px"><button style="flex:1;border-radius:12px;background:#ebdfca;padding:12px;color:#513925;font:15px system-ui">不统计</button><button style="flex:1;border-radius:12px;background:#526446;color:#fff;padding:12px;font:15px system-ui">同意统计</button></div>'
 document.body.append(d)
 const [no,yes]=d.querySelectorAll('button')
 no.onclick=()=>{d.close();d.remove()}
 yes.onclick=()=>{
 let vid=id()
 try{const old=JSON.parse(localStorage.getItem('diary30v'));if(old?.until>Date.now())vid=old.vid;else localStorage.setItem('diary30v',JSON.stringify({vid,until:Date.now()+2592000000}))}catch{}
 visit={vid,sid:id(),code:invite?code:'',alias:d.querySelector('input')?.value||''}
 no.onclick();tick()
 }
 d.addEventListener('keydown',e=>e.stopPropagation())
 if(!document.getElementById('game').hidden&&document.getElementById('cover').hidden)return
 d.showModal()
 }
 if(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')init().catch(()=>{})
})()

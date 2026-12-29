const id=()=>crypto.randomUUID().replaceAll('-','')
const valid=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x)
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1f<>]/g,'').trim().slice(0,n):''
export async function onRequest({request:r,env}){
 const db=env.DB,key=env.DIARY_ADMIN_KEY
 if(!db||!key||key.length<24)return reply({error:'请先配置 DB 和 DIARY_ADMIN_KEY'},503)
 if(r.method!=='POST'||!r.headers.get('Content-Type')?.startsWith('application/json')||(r.headers.get('Origin')&&r.headers.get('Origin')!==new URL(r.url).origin))return reply({},403)
 const now=Math.floor(Date.now()/1000),day=86400,start=Math.floor((now+28800)/day)*day-28800,cut=start-29*day
 const sql=(q,...p)=>p.length?db.prepare(q).bind(...p):db.prepare(q)
 try{
 const raw=await r.text();if(raw.length>1400)return reply({},413)
 const b=JSON.parse(raw),{op,code=''}=b
 if(op==='ready'){
  await sql('SELECT 1 FROM visits LIMIT 1').first()
  return reply({ready:true,invite:valid(code)&&!!await sql('SELECT 1 FROM invites WHERE code=? AND active=1',code).first()})
 }
 if(op==='visit'){
  const {sid,vid,seq,seconds,mask,visible}=b
  if(!valid(sid)||!valid(vid)||(code!==''&&!valid(code))||![seq,seconds,mask].every(x=>Number.isSafeInteger(x)&&x>=0)||seq>1000000||mask>511||seconds>86400||typeof visible!=='boolean')return reply({},400)
  const alias=code?clean(b.alias,16):''
  const result=await sql(`INSERT INTO visits(sid,vid,code,alias,started,seen,visible,seconds,mask,seq)
  SELECT ?,?,?,?,?,?,?,?,?,? WHERE ?='' OR EXISTS(SELECT 1 FROM invites WHERE code=? AND active=1)
  ON CONFLICT(sid) DO UPDATE SET seen=excluded.seen,visible=excluded.visible,seconds=max(visits.seconds,min(?,excluded.seen-visits.started+2)),mask=visits.mask|excluded.mask,seq=excluded.seq
  WHERE visits.vid=excluded.vid AND visits.code=excluded.code AND visits.seq<excluded.seq`,sid,vid,code,alias,now,now,+visible,Math.min(seconds,2),mask,seq,code,code,seconds).run()
  if(seq===1)await sql('DELETE FROM visits WHERE started<?',cut).run()
  return reply({ok:true,changed:result.meta.changes>0})
 }
 if(r.headers.get('Authorization')!=='Bearer '+key)return reply({error:'管理密钥不正确'},401)
 if(op==='new'){
  const label=clean(b.label,32),code=id()
  if(!label)return reply({error:'请输入备注'},400)
  await sql('INSERT INTO invites(code,label,created) VALUES(?,?,?)',code,label,now).run()
  return reply({code})
 }
 if(op==='stop'&&valid(code)){
  await db.batch([sql('UPDATE invites SET active=0 WHERE code=?',code),sql('DELETE FROM visits WHERE code=?',code),sql('DELETE FROM invites WHERE code=?',code)])
  return reply({ok:true})
 }
 if(op!=='stats')return reply({},400)
 const [_,summary,links,details,trend,chapters]=await db.batch([
 sql('DELETE FROM visits WHERE started<?',cut),
 sql(`SELECT count(distinct vid) uv,count(*) pv,count(distinct CASE WHEN started>=? THEN vid END) today,count(distinct CASE WHEN visible=1 AND seen>=? THEN vid END) online,round(avg(seconds)) avg,round(100.0*avg(mask=511)) rate FROM visits`,start,now-45),
 sql('SELECT i.code,i.label,count(v.sid) pv,count(distinct v.vid) uv,coalesce(sum(v.seconds),0) seconds,max(v.seen) seen FROM invites i LEFT JOIN visits v ON i.code=v.code GROUP BY i.code ORDER BY i.created DESC'),
 sql("SELECT code,alias,started,seen,seconds,visible AND seen>=? online FROM visits WHERE code<>'' ORDER BY started DESC LIMIT 100",now-45),
 sql('SELECT cast((started+28800)/86400 AS INTEGER) d,count(distinct vid) n FROM visits WHERE started>=? GROUP BY d',start-6*day),
 sql('SELECT '+Array.from({length:9},(_,i)=>'count(CASE WHEN mask & '+(1<<i)+' THEN 1 END) c'+i).join(',')+' FROM visits')])
 return reply({summary:summary.results[0],links:links.results,details:details.results,trend:trend.results,chapters:chapters.results[0],day:Math.floor((now+28800)/day)})
 }catch{return reply({error:'请核对 D1 表结构和绑定'},500)}
}
export default {fetch(request,env){return new URL(request.url).pathname==='/api/visits'?onRequest({request,env}):env.ASSETS.fetch(request)}}

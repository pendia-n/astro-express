import {room} from './rooms.mjs'
export {Sprint} from './sprint.mjs';
import {auth,gameUser} from './auth.mjs';
import {CONFIG as C} from './config.mjs';
import {periodOf,periodEnd,compare,rankRows,minimumRoundMs,validStats} from './rules.mjs';
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const wallet=(env,path,body)=>env.BALAGAN_WALLET.fetch('https://wallet.internal/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({game:C.id,...body})});
export class Arcade{
 constructor(state,env){this.state=state;this.env=env;this.sql=state.storage.sql;state.blockConcurrencyWhile(async()=>{
 this.sql.exec(`CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,user_id TEXT,username TEXT,mode TEXT,period INTEGER,level INTEGER,cleared INTEGER DEFAULT 0,score INTEGER DEFAULT 0,kills INTEGER DEFAULT 0,started INTEGER,round_started INTEGER,duration INTEGER,closed INTEGER DEFAULT 0,reason TEXT)`);
 this.sql.exec(`CREATE TABLE IF NOT EXISTS scores(period INTEGER,user_id TEXT,username TEXT,run_id TEXT,cleared INTEGER,score INTEGER,kills INTEGER,PRIMARY KEY(period,user_id))`);
 if(!this.sql.exec('PRAGMA table_info(scores)').toArray().some(col=>col.name==='distance')){
  this.sql.exec('ALTER TABLE scores ADD COLUMN distance INTEGER');
 }
 this.sql.exec(`CREATE TABLE IF NOT EXISTS payments(key TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,paid INTEGER DEFAULT 0)`);
 this.sql.exec(`CREATE TABLE IF NOT EXISTS periods(id INTEGER PRIMARY KEY,settled INTEGER DEFAULT 0)`);
 });}
 async pay(){for(const p of this.sql.exec('SELECT * FROM payments WHERE paid=0 LIMIT 100').toArray()){try{const r=await wallet(this.env,'arcade-grant',{userId:p.user_id,key:p.key,amount:p.amount});if(r.ok)this.sql.exec('UPDATE payments SET paid=1 WHERE key=?',p.key)}catch{}}}
 async settle(now){if(C.ranking){for(const {id} of this.sql.exec('SELECT id FROM periods WHERE id<? AND settled=0',periodOf(now)).toArray()){const rows=rankRows(this.sql.exec('SELECT * FROM scores WHERE period=?',id).toArray());this.state.storage.transactionSync(()=>{for(const r of rows)if(r.reward)this.sql.exec('INSERT OR IGNORE INTO payments(key,user_id,amount) VALUES(?,?,?)',`ranking:${id}:${r.user_id}`,r.user_id,r.reward);this.sql.exec('UPDATE periods SET settled=1 WHERE id=?',id)})}}await this.pay()}
 async fetch(request){return this.state.blockConcurrencyWhile(async()=>{const b=await request.json(),now=Date.now(),period=periodOf(now);
 if(b.action==='settle'){await this.settle(now);return json({ok:true})}
 if(b.action==='board'){if(!C.ranking)return json({error:'No ranking in this game'},404);const selected=Number.isSafeInteger(b.period)?Math.min(period,b.period):period;return json({period:selected,currentPeriod:period,endsAt:periodEnd(selected),hours:C.hours,prizes:C.prizes,rows:rankRows(this.sql.exec('SELECT * FROM scores WHERE period=?',selected).toArray()).slice(0,100).map(({user_id,run_id,reward,...r})=>{const p=this.sql.exec('SELECT paid,amount FROM payments WHERE key=?',`ranking:${selected}:${user_id}`).toArray()[0];return {...r,awarded:p?.paid?p.amount:null}})})}
 const u=b.user;if(!u?.id)return json({error:'Sign in with Balagan to enter.'},401);
 if(b.action==='start'){
 if(!['solo','hvm'].includes(b.mode)||!Number.isSafeInteger(b.level)||b.level<1||b.level>100000)return json({error:'Invalid mode or round'},400);
 if(b.mode==='hvm'&&![180,240,300].includes(b.duration))b.duration=180;
 const id=typeof b.requestId==='string'&&/^[a-f0-9-]{36}$/.test(b.requestId)?b.requestId:crypto.randomUUID();
 const prior=this.sql.exec('SELECT * FROM runs WHERE id=?',id).toArray()[0];if(prior)return prior.user_id===u.id&&!prior.closed?json({id,level:prior.level,cost:C.fees[prior.mode]}):json({error:'Start already used'},409);
 if(C.id!=='unclasp-slime'&&b.level!==1)return json({error:'Start at round 1'},400);
 const entry=await wallet(this.env,'arcade-entry',{userId:u.id,runId:id,mode:b.mode});if(!entry.ok){let d=await entry.json().catch(()=>({}));return json({error:entry.status===402?'Not enough tokens. Open your Balagan wallet.':'Entry could not be confirmed. Retry.',...d},entry.status)}
 this.sql.exec('UPDATE runs SET closed=1,reason=? WHERE user_id=? AND closed=0','replaced',u.id);
 this.sql.exec('INSERT INTO runs(id,user_id,username,mode,period,level,started,round_started,duration) VALUES(?,?,?,?,?,?,?,?,?)',id,u.id,u.username,b.mode,period,b.level,now,now,b.duration||180);this.sql.exec('INSERT OR IGNORE INTO periods(id) VALUES(?)',period);
 return json({id,level:b.level,cost:C.fees[b.mode],endsAt:C.ranking?periodEnd(period):null});}
 const run=this.sql.exec('SELECT * FROM runs WHERE id=? AND user_id=?',b.id,u.id).toArray()[0];if(!run)return json({error:'Run not found'},404);
 const saveBest=(cleared,score,kills,distance)=>{
  if(run.mode!=='solo'||run.period!==period||distance<=0)return;
  const best=this.sql.exec('SELECT * FROM scores WHERE period=? AND user_id=?',period,u.id).toArray()[0];
  if(best && compare({cleared,score,kills,distance},best)>=0)return;
  this.sql.exec('INSERT OR REPLACE INTO scores(period,user_id,username,run_id,cleared,score,kills,distance) VALUES(?,?,?,?,?,?,?,?)',period,u.id,u.username,run.id,cleared,score,kills,distance);
 };
 if(b.action==='end'){
  if(!run.closed){
   const distance=Number.isSafeInteger(b.distance)?Math.min(b.distance,run.cleared*1000+999,Math.ceil((now-run.started)/1000*(75+10*Math.log2(run.level+1)))):0;
   saveBest(run.cleared,run.score,run.kills,Math.max(run.cleared*1000,distance));
   this.sql.exec('UPDATE runs SET closed=1,reason=? WHERE id=?',b.reason==='death'?'death':'quit',run.id);
  }
  await this.pay();return json({ok:true});
 }
 if(b.action!=='clear')return json({error:'Unknown action'},400);
 if(b.level===run.level-1)return json({ok:true,duplicate:true,cleared:run.cleared});
 if(run.closed||now-run.started>7*86400000)return json({error:'This attempt has ended'},409);
 if(b.level!==run.level)return json({error:'Round sequence mismatch'},409);
 if(!validStats(b))return json({error:'Invalid statistics'},400);
 if(now-run.round_started<minimumRoundMs(run)-Math.min(1000,minimumRoundMs(run)*.05))return json({error:'Round completed too early'},409);
 const cleared=run.cleared+1,score=run.score+b.score,kills=run.kills+b.kills;
 let final=run.mode==='hvm'&&(C.id!=='deimp-totem'||cleared>=10)||C.id==='deimp-totem'&&run.mode==='solo'&&b.level>=200;
 const milestone=run.mode==='solo'&&cleared%C.every===0?C.milestone:run.mode==='hvm'&&final?C.hvmReward:0;
 this.state.storage.transactionSync(()=>{
 this.sql.exec('UPDATE runs SET level=?,cleared=?,score=?,kills=?,round_started=?,closed=?,reason=? WHERE id=?',run.level+1,cleared,score,kills,now,final?1:0,final?'completed':null,run.id);
 saveBest(cleared,score,kills,cleared*1000);
 if(milestone)this.sql.exec('INSERT OR IGNORE INTO payments(key,user_id,amount) VALUES(?,?,?)',`${run.mode==='solo'?'milestone':'win'}:${run.id}:${cleared}`,u.id,milestone);
 });await this.pay();const pending=this.sql.exec('SELECT COUNT(*) AS n FROM payments WHERE user_id=? AND paid=0',u.id).toArray()[0].n;return json({ok:true,cleared,reward:milestone,pending:pending>0,finished:final});
 });}
}
const rpc=(env,data)=>env.ARCADE.get(env.ARCADE.idFromName(C.id+'-v1')).fetch('https://arcade.internal/',{method:'POST',body:JSON.stringify(data)});
export default{async scheduled(c,env,ctx){ctx.waitUntil(rpc(env,{action:'settle'}))},async fetch(request,env){try{const url=new URL(request.url);if(url.pathname==='/api/sprint'){
 if(request.headers.get('Origin')!==url.origin||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:403})
 const user=await gameUser(request,env)
 const headers=new Headers({Upgrade:'websocket'})
 if(user?.id)headers.set("X-Seat",user.id)
 if(user?.username)headers.set('X-Name',encodeURIComponent(user.username))
 return room(env.SPRINT,'rails',request,headers)
}
const a=await auth(request,env);if(a)return a;if(url.pathname==='/api/me')return json({user:await gameUser(request,env),game:C});if(url.pathname==='/api/rankings'&&request.method==='GET')return rpc(env,{action:'board',period:url.searchParams.has('period')?Number(url.searchParams.get('period')):undefined});if(url.pathname.startsWith('/api/runs/')){if(request.method!=='POST')return json({error:'Method'},405);if(request.headers.get('Origin')!==url.origin)return json({error:'Origin'},403);const user=await gameUser(request,env);if(!user)return json({error:'Sign in with Balagan'},401);const body=await request.json();if(JSON.stringify(body).length>4096)return json({error:'Payload'},413);return rpc(env,{...body,user,action:url.pathname.split('/').at(-1)})}if(url.pathname.startsWith('/api/'))return json({error:'Not found'},404);return env.ASSETS.fetch(request)}catch{return json({error:'Service temporarily unavailable. Retry.'},503)}}};

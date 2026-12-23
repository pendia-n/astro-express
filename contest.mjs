// Private to one room. Account IDs come from the Worker session, never from score packets.
export function contest(game,players){
 const seats=players.filter(p=>p.uid)
 const distinct=new Set(seats.map(p=>p.uid))
 return {game,match:crypto.randomUUID(),seats,eligible:distinct.size>=2&&distinct.size===seats.length}
}
export function sample(p,now,progress){
 if(!p.uid)return
 p.activity??={start:now,last:now,ms:0,changes:0}
 const a=p.activity
 a.ms+=Math.min(1000,Math.max(0,now-a.last))
 a.last=now
 if(a.previous!==progress&&(!a.changed||now-a.changed>=500)){a.changes++;a.changed=now}
 a.previous=progress
}
export async function settle(env,c,winner){
 if(!c?.eligible)return 'Practice match · Two distinct signed-in players required'
 if(c.game==='unclasp-slime'&&winner?.room?.round!==3)return 'No credit · Final round not reached'
 if(!winner?.uid||winner.failed||winner.out||winner.left)return 'No eligible first-place finish'
 const active=p=>!p.invalid&&!p.left&&p.activity?.ms>=15000&&p.activity.changes>=3
 const peer=c.seats.find(p=>p.uid!==winner.uid&&active(p))
 if(!active(winner)||!peer)return 'No reward · Participation check not met'
 const body=JSON.stringify({game:c.game,userId:winner.uid,match:c.match,opponent:peer.uid,finished:Math.floor(Date.now()/1000)})
 for(let i=0;i<3;i++){
  try{
   const res=await env.BALAGAN_WALLET.fetch('https://wallet.internal/multiplayer',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(2500)})
   if(!res.ok)continue
   const {amount,reason}=await res.json()
   return amount?'Winner credited +'+amount+' tokens':reason==='limit'?'No credit · Daily or opponent limit':'No credit · Match validation failed'
  }catch{}
 }
 return 'Credit unconfirmed · Check wallet history'
}

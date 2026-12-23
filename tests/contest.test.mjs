import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contest,sample,settle} from '../contest.mjs'
test('no wallet call for guests, bots, repeat accounts, idle seats, early quits or invalid stats',async()=>{
 const a={uid:'a'},b={uid:'b'}
 const env={BALAGAN_WALLET:{fetch(){throw Error('unexpected')}}}
 let calls=0
 env.BALAGAN_WALLET.fetch=()=>{calls++;return Response.json({amount:2})}
 for(const roster of [[a,{}],[a,{uid:'a'}],[a,b]])await settle(env,contest('astroexpress',roster),a)
 for(let t=1;t<=17001;t+=250)for(const p of [a,b])sample(p,t,t)
 const c=contest('astroexpress',[a,b])
 for(const winner of [{cpu:true},{},{...a,invalid:true},{...a,failed:true},{...a,left:true}])await settle(env,c,winner)
 b.left=true
 await settle(env,c,a)
 assert.equal(calls,0)
 b.left=false
 assert.match(await settle(env,c,a),/credited/)
 assert.equal(calls,1)
})
test('network retries keep a stable receipt and only the tournament final pays',async()=>{
 const a={uid:'a',room:{round:2}},b={uid:'b'}
 for(let t=1;t<=17001;t+=250)for(const p of [a,b])sample(p,t,t)
 const c=contest('unclasp-slime',[a,b]),calls=[]
 const env={BALAGAN_WALLET:{fetch(url,opt){calls.push(opt.body);if(calls.length===1)throw Error('retry');return Response.json({amount:4})}}}
 await settle(env,c,a)
 assert.equal(calls.length,0)
 a.room.round=3
 assert.match(await settle(env,c,a),/credited/)
 assert.equal(calls[0],calls[1])
})

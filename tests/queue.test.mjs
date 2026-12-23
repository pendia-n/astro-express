import test from 'node:test'
import assert from 'node:assert/strict'
import {allocate} from '../rooms.mjs'
test('human queue waits up to 30 seconds and rotates on capacity',async()=>{
 const state={},start=Date.now()
 const a=await allocate(state,2,true).json()
 assert.ok(a.until>=start+30000)
 assert.equal((await allocate(state,2,true).json()).id,a.id)
 assert.notEqual((await allocate(state,2,true).json()).id,a.id)
 const q=await allocate({},2).json()
 assert.ok(q.until<=Date.now()+2000)
})

import {HumanQueue} from '../human-queue.mjs'
test('after sleep, restore FIFO names and deliver events once',()=>{
 const seats=[3,1,2].map(order=>{
  let record={waiting:true,order,world:'city',name:'P'+order,cap:7}
  return {readyState:1,deserializeAttachment:()=>record,serializeAttachment:r=>{record=r},send(){}}
 })
 seats[2].readyState=3
 const events=[]
 const q=new HumanQueue({getWebSockets:()=>seats},request=>{
  events.push(request.headers.get('X-Live-Name'))
  return {message:e=>events.push(e.data),leave:()=>events.push('left')}
 })
 q.launch()
 q.launch()
 q.message(seats[0],'score')
 q.leave(seats[0])
 q.leave(seats[0])
 assert.deepEqual(events,['P1','P3','score','left'])
})
test('a burst of 1000 arrivals respects room limits and arrival order',async()=>{
 const cap=5,state={},groups=new Map()
 const packets=Array.from({length:1000},()=>allocate(state,cap,true).json())
 for(const {id,n} of await Promise.all(packets)){
  assert.equal(n,(groups.get(id)||0)+1)
  assert.ok(n<=cap)
  groups.set(id,n)
 }
 assert.equal(groups.size,Math.ceil(1000/cap))
})

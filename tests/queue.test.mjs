import test from 'node:test'
import assert from 'node:assert/strict'
import {allocate} from '../rooms.mjs'
test('one shared two-second window rotates at capacity',async()=>{
 const state={},start=Date.now()
 const a=await allocate(state,2).json()
 assert.ok(a.until>=start+2000&&a.until<=Date.now()+2000)
 assert.equal((await allocate(state,2).json()).id,a.id)
 assert.notEqual((await allocate(state,2).json()).id,a.id)
})
test('a burst of 1000 arrivals respects room limits and arrival order',async()=>{
 const cap=5,state={},groups=new Map()
 const packets=Array.from({length:1000},()=>allocate(state,cap).json())
 for(const {id,n} of await Promise.all(packets)){
  assert.equal(n,(groups.get(id)||0)+1)
  assert.ok(n<=cap)
  groups.set(id,n)
 }
 assert.equal(groups.size,Math.ceil(1000/cap))
})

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

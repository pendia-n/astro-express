import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {Sprint} from '../sprint.mjs'
const source=readFileSync(new URL('../engine/game.js',import.meta.url),'utf8')
const rules=source.slice(source.indexOf('function propulsion('),source.indexOf('function runDry('))
const {propulsion,spendFuel,bankStars,tryBoost}=runInNewContext(
 rules+';({propulsion,spendFuel,bankStars,tryBoost})',{clamp:(n,a,b)=>Math.max(a,Math.min(n,b)),sfx:{boost(){}},toast(){}})
const player=()=>({fuel:100,stars:0,coins:0,clean:0,stun:0,magnetT:0,zeal:10})
test('actual pickups fill in complete twenties, with carry and cap',()=>{
 const p=player()
 p.fuel=60
 bankStars(p,19,1);assert.equal(p.fuel,60)
 bankStars(p,42,1);assert.equal(p.fuel,75);assert.equal(p.stars,1)
 bankStars(p,19,100);assert.equal(p.fuel,76)
 bankStars(p,100,1);assert.equal(p.fuel,100)
})
test('fuel burn reaches zero and solo difficulty caps at 100',()=>{
 for(const sector of [1,50,100,300]){
  const p=player(),{burn,refill}=propulsion(sector)
  assert.ok(burn>=5&&burn<=10&&refill>=1&&refill<=5)
  assert.equal(spendFuel(p,100/burn,sector),false)
  assert.equal(p.fuel,0)
 }
 assert.equal(propulsion(1).burn,5);assert.equal(propulsion(120).refill,1)
})
test('clean-time recharge, toggling, minimum charge and exhaustion',()=>{
 const p=player()
 tryBoost(p);spendFuel(p,1,1);assert.equal(p.zeal,5)
 tryBoost(p);tryBoost(p);assert.equal(p.magnetT,0)
 p.fuel=100;spendFuel(p,19,1);assert.equal(p.zeal,15)
 tryBoost(p);p.fuel=100;spendFuel(p,3,1)
 assert.equal(p.zeal,0);assert.equal(p.magnetT,0)
})
test('one to five arrivals share a five-racer field with labelled bots',()=>{
 for(let n=1;n<=5;n++){
  const sprint=new Sprint(),packets=[]
  const heat={racers:Array.from({length:n},()=>({done:true,socket:{send:m=>packets.push(JSON.parse(m)),close(){}}}))}
  sprint.launch(heat)
  assert.equal(heat.rails,6)
  assert.equal(new Set(heat.racers.map(r=>r.l)).size,5)
  assert.equal(packets.length,n)
  assert.equal(packets[0].names.filter(name=>name.endsWith('· Bot')).length,5-n)
 }
})
test('pickup bundles conserve star value across all sectors and optional lines',()=>{
 const packets=runInNewContext(source.slice(source.indexOf('function packets('),source.indexOf('function fuelLine('))+';packets')
 for(let n=1;n<=160;n++){
  const a=packets(n)
  assert.equal(a.reduce((x,y)=>x+y,0),n)
  assert.ok(a.every(x=>[1,2,5,10,20].includes(x)))
  assert.ok(a.length<=24)
 }
 assert.equal(packets(16).length,16)
})

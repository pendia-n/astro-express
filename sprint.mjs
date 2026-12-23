import {contest,sample,settle} from './contest.mjs'
import {allocate} from './rooms.mjs'
// Casual, unranked sprints. Each socket belongs to exactly one heat.
export class Sprint {
  constructor(state,env){this.env=env}
  waiting = null
  fetch(request){
    if(request?.headers.get('X-Allocate'))return allocate(this,5)
    const pair = new WebSocketPair()
    const socket = pair[1]
    socket.accept()
    let heat = this.waiting
    if(!heat){
      heat=this.waiting={racers:[],started:false}
      setTimeout(()=>this.launch(heat),Math.max(0,(Number(request?.headers.get("X-Until"))||Date.now()+2000)-Date.now()))
    }
    const rider={uid:request.headers.get('X-Seat'),name:decodeURIComponent(request?.headers.get("X-Name")||""),socket,d:0,l:0,c:0,done:false,out:false,last:0}
    heat.racers.push(rider)
    const notify=()=>{for(const r of heat.racers)if(r.socket.readyState===1)r.socket.send(JSON.stringify({waiting:heat.racers.length}))}
    notify()
    const drop=()=>{
      if(!heat.started){heat.racers=heat.racers.filter(r=>r!==rider);notify()}
      else if(!rider.done)rider.left=rider.done=rider.out=true
    }
    socket.addEventListener('close',drop)
    socket.addEventListener('error',drop)
    socket.addEventListener('message',e=>{
      const now=Date.now()
      if(!heat.started||rider.done||now<heat.go||now-rider.last<50||typeof e.data!=='string'||e.data.length>180)return
      try{
        const {d,l,c,f=100,out}=JSON.parse(e.data)
        if(!Number.isFinite(d)||d<rider.d||d>Math.min(2500,(now-heat.go)*.060+8)||!Number.isInteger(l)||l<0||l>=heat.rails||!Number.isInteger(c)||c<0||c>5000)return
        if(!Number.isFinite(f)||f<0||f>100)return
        const seconds=(now-(rider.last||heat.go))/1000
        if(c<rider.c||c-rider.c>seconds*60+32||d-rider.d>seconds*65+24||f>101-5*(now-heat.go)/1000+5*Math.floor(c/20)+6)rider.invalid=true
        sample(rider,now,Math.floor(d/100))
        Object.assign(rider,{d,l,c,f,out:!!out||f===0,last:now,done:!!out||f===0||d>=2500})
      }catch{}
    })
    if(heat.racers.length===5)this.launch(heat)
    return new Response(null,{status:101,webSocket:pair[0]})
  }
  launch(heat){
    if(heat.started)return
    this.waiting=null
    heat.started=true
    const racers=heat.racers,humans=racers.length
    if(!humans)return
    while(racers.length<5){
      const index=racers.length-humans
      racers.push({bot:true,name:'Astro '+(index+1)+' · Bot',d:0,c:0,f:100,last:0,
        speed:46+Math.random()*10,phase:Math.random()*6.28,harvest:11+Math.random()*4})
    }
    const n=racers.length
    const match=contest('astroexpress',racers)
    heat.rails=Math.min(n+2,6)
    heat.go=Date.now()+2000
    racers.forEach((r,i)=>{
      r.l=Math.round(i*(heat.rails-1)/(n-1))
      if(!r.bot)r.socket.send(JSON.stringify({eligible:match.eligible,n,i,names:racers.map((x,j)=>x.name||"Guest "+(j+1)),seed:heat.go}))
    })
    const timer=setInterval(async()=>{
      const now=Date.now()
      const active=racers.some(r=>!r.bot&&!r.done)
      for(const r of racers)if(r.bot&&!r.done){
        if(!active){r.done=r.out=true;continue}
        if(now<=heat.go)continue
        const elapsed=(now-heat.go)/1000,dt=(now-(r.last||heat.go))/1000
        r.last=now
        r.d=Math.min(2500,r.d+dt*(r.speed+2*Math.sin(elapsed+r.phase))*Math.min(1,elapsed))
        r.l=Math.round((1+Math.sin(elapsed*.65+r.phase))*(heat.rails-1)/2)
        r.c=Math.floor(r.d*r.harvest/r.speed)
        r.f=Math.max(0,100-5*elapsed+5*Math.floor(r.c/20))
        r.out=r.f===0
        r.done=r.out||r.d>=2500
      }
      for(const r of racers)if(!r.done&&now-Math.max(heat.go,r.last)>12000)r.left=r.done=r.out=true
      if(now>heat.go+150000)for(const r of racers)if(!r.done)r.done=r.out=true
      const end=racers.every(r=>r.done)
      let reward=''
      if(end){
        clearInterval(timer)
        const winner=racers.filter(r=>!r.out&&r.d>=2500).sort((a,b)=>a.last-b.last)[0]
        reward=await settle(this.env,match,winner)
      }
      const msg=JSON.stringify({reward,end,remaining:heat.go-now,rows:racers.map(({d,l,c,f,out,done,last})=>({d,l,c,f,out,done,last}))})
      for(const r of racers)if(!r.bot&&r.socket.readyState===1){
        r.socket.send(msg)
        if(end)r.socket.close(1000)
      }

    },100)
  }
}

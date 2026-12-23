import {HumanQueue} from './human-queue.mjs'
import {allocate} from './rooms.mjs'
// Casual, unranked sprints. Each socket belongs to exactly one heat.
export class Sprint {
  constructor(state){this.state=state}
  waiting = null
  admit(request,socket){return this.fetch(request,socket)}
  queue(){return this.humanQueue??=new HumanQueue(this.state,(req,s)=>this.admit(req,s))}
  alarm(){this.queue().launch()}
  webSocketMessage(s,data){this.queue().message(s,data)}
  webSocketClose(s){this.queue().leave(s)}
  webSocketError(s){this.queue().leave(s)}

  fetch(request,accepted){
    if(request?.headers.get('X-Allocate'))return allocate(this,5,new URL(request.url).searchParams.get("humans")==="1")
    if(!accepted&&new URL(request.url).searchParams.get('humans')==='1')return this.queue().join(request,5,true)
    const pair = accepted?null:new WebSocketPair()
    const socket = accepted||pair[1]
    if(!accepted)socket.accept()
    let heat = this.waiting
    if(!heat){
      heat=this.waiting={racers:[],only:new URL(request.url).searchParams.get("humans")==="1",started:false}
      setTimeout(()=>this.launch(heat),Math.max(0,(Number(request?.headers.get("X-Until"))||Date.now()+2000)-Date.now()))
    }
    const rider={name:decodeURIComponent(request?.headers.get("X-Name")||""),socket,d:0,l:0,c:0,done:false,out:false,last:0}
    heat.racers.push(rider)
    const notify=()=>{for(const r of heat.racers)if(r.socket.readyState===1)r.socket.send(JSON.stringify({waiting:heat.racers.length}))}
    notify()
    const drop=()=>{
      if(!heat.started){heat.racers=heat.racers.filter(r=>r!==rider);notify()}
      else if(!rider.done)rider.done=rider.out=true
    }
    const message=e=>{
      const now=Date.now()
      if(!heat.started||rider.done||now<heat.go||now-rider.last<50||typeof e.data!=='string'||e.data.length>180)return
      try{
        const {d,l,c,f=100,out}=JSON.parse(e.data)
        if(!Number.isFinite(d)||d<rider.d||d>Math.min(2500,(now-heat.go)*.060+8)||!Number.isInteger(l)||l<0||l>=heat.rails||!Number.isInteger(c)||c<0||c>5000)return
        if(!Number.isFinite(f)||f<0||f>100)return
        Object.assign(rider,{d,l,c,f,out:!!out||f===0,last:now,done:!!out||f===0||d>=2500})
      }catch{}
    }
    if(heat.racers.length===5)this.launch(heat)
  if(accepted)return {message,leave:drop}
  socket.addEventListener('message',message)
  socket.addEventListener('close',drop)
  socket.addEventListener('error',drop)
    return new Response(null,{status:101,webSocket:pair[0]})
  }
  launch(heat){
    if(heat.started)return
    this.waiting=null
    heat.started=true
    const racers=heat.racers,n=racers.length
    if(n<2){for(const r of racers){r.socket.send(JSON.stringify(heat.only?{empty:true}:{bot:true}));r.socket.close(1000)}return}
    heat.rails=Math.min(n+2,6)
    heat.go=Date.now()+2000
    racers.forEach((r,i)=>{
      r.l=Math.round(i*(heat.rails-1)/(n-1))
      r.socket.send(JSON.stringify({n,i,names:racers.map((x,j)=>x.name||"Guest "+(j+1)),seed:heat.go}))
    })
    const timer=setInterval(()=>{
      const now=Date.now()
      for(const r of racers)if(!r.done&&now-Math.max(heat.go,r.last)>12000)r.done=r.out=true
      if(now>heat.go+150000)for(const r of racers)if(!r.done)r.done=r.out=true
      const end=racers.every(r=>r.done)
      const msg=JSON.stringify({end,remaining:heat.go-now,rows:racers.map(({d,l,c,f,out,done,last})=>({d,l,c,f,out,done,last}))})
      for(const r of racers)if(r.socket.readyState===1){
        r.socket.send(msg)
        if(end)r.socket.close(1000)
      }
      if(end)clearInterval(timer)
    },100)
  }
}

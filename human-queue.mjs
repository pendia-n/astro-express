// Only the longer humans-only wait hibernates. Match timers start at admission.
export class HumanQueue {
 constructor(state, admit) {
  this.state=state
  this.admit=admit
  this.handlers=new Map()
 }
 waiting(){
  return this.state.getWebSockets().filter(s=>s.readyState===1 && s.deserializeAttachment()?.waiting)
    .sort((a,b)=>a.deserializeAttachment().order-b.deserializeAttachment().order)
 }
 async join(request,cap,rail=false){
  const seats=this.waiting()
  const until=Number(request.headers.get('X-Until'))
  if(!until || until<=Date.now() || seats.length>=cap || this.handlers.size)
   return new Response('Match closed',{status:409})
  const [client,socket]=Object.values(new WebSocketPair())
  this.state.acceptWebSocket(socket)
  const url=new URL(request.url)
  socket.serializeAttachment({waiting:true,order:(seats.at(-1)?.deserializeAttachment().order||0)+1,
    world:url.searchParams.get('world'),name:request.headers.get(rail?'X-Name':'X-Live-Name')||'',cap,rail})
  this.notify()
  if(seats.length+1===cap){
   this.launch()
   await this.state.storage.deleteAlarm()
  }else if(!seats.length) await this.state.storage.setAlarm(until)
  return new Response(null,{status:101,webSocket:client})
 }
 notify(){
  const seats=this.waiting()
  for(const s of seats){
   const {rail,cap}=s.deserializeAttachment()
   s.send(JSON.stringify(rail?{waiting:seats.length}:{kind:'waiting',count:seats.length,cap}))
  }
 }
 launch(){
  for(const s of this.waiting()){
   const {world,name,rail}=s.deserializeAttachment()
   s.serializeAttachment({waiting:false})
   const headers={'X-Until':String(Date.now()),[rail?'X-Name':'X-Live-Name']:name}
   const request=new Request('https://internal/?humans=1&world='+encodeURIComponent(world||''),{headers})
   this.handlers.set(s,this.admit(request,s))
  }
 }
 message(s,data){
  const handler=this.handlers.get(s)
  if(handler)handler.message({data})
  else if(!s.deserializeAttachment()?.waiting)s.close(1011,'Match ended')
 }
 leave(s){
  const handler=this.handlers.get(s)
  this.handlers.delete(s)
  if(handler)handler.leave()
  else if(s.deserializeAttachment()?.waiting){
   s.serializeAttachment(null)
   this.notify()
  }
 }
}

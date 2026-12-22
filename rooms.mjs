// The queue holds only short-lived allocations. Game traffic goes directly to a room.
export function allocate(state,cap,only=false){
 const now=Date.now()
 if(!state.batch||state.batch.until<=now||state.batch.n>=cap)
   state.batch={id:crypto.randomUUID(),until:now+(only?30000:2000),n:0}
 state.batch.n++
 return Response.json(state.batch)
}
export async function room(binding,key,request,headers){
 const url=new URL(request.url),only=url.searchParams.get('humans')==='1'
 if(only)key+=':humans'
 const queue=binding.get(binding.idFromName('queue:'+key))
 const ticket=await (await queue.fetch('https://internal'+url.pathname+url.search,{headers:{'X-Allocate':'1'}})).json()
 headers.set('X-Until',String(ticket.until))
 return binding.get(binding.idFromName('match:'+ticket.id)).fetch(new Request(request.url,{headers}))
}

// The queue holds only short-lived allocations. Game traffic goes directly to a room.
export function allocate(state,cap){
 const now=Date.now()
 if(!state.batch||state.batch.until<=now||state.batch.n>=cap)
   state.batch={id:crypto.randomUUID(),until:now+2000,n:0}
 state.batch.n++
 return Response.json(state.batch)
}
export async function room(binding,key,request,headers){
 const url=new URL(request.url)
 url.searchParams.delete('humans')
 const queue=binding.get(binding.idFromName('queue:'+key))
 const ticket=await (await queue.fetch('https://internal'+url.pathname+url.search,{headers:{'X-Allocate':'1'}})).json()
 headers.set('X-Until',String(ticket.until))
 return binding.get(binding.idFromName('match:'+ticket.id)).fetch(new Request(url,{headers}))
}

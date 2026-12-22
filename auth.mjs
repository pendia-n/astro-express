const HUB='https://balagan.live', GAME='astroexpress', SESSION='__Host-balagan', PENDING='__Host-balagan-handoff'
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)))
const cookie=(request,name)=>request.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
const redirect=(url,cookies=[])=>{const h=new Headers({Location:url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})}
const safePath=value=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')&&!/[\\\x00-\x1f\x7f]/.test(value)?new URL(value,'https://game.invalid').pathname+new URL(value,'https://game.invalid').search+new URL(value,'https://game.invalid').hash:'/';
async function auth(request,env){
 const url=new URL(request.url);if(request.method!=='GET')return null
 if(url.pathname==='/auth/start'||url.pathname==='/auth/restore'){
  const next=safePath(url.searchParams.get('next'));if(await gameUser(request,env))return redirect(next);
  const verifier=random(32),state=random(16),challenge=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
  const query=new URLSearchParams({game:GAME,challenge,state});if(url.pathname==='/auth/restore')query.set('prompt','none')
  return redirect(HUB+'/api/authorize?'+query,[PENDING+'='+encodeURIComponent(JSON.stringify({verifier,state,next}))+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=900'])
 }
 if(url.pathname!=='/auth/callback')return null
 let pending;try{pending=JSON.parse(decodeURIComponent(cookie(request,PENDING)||'null'))}catch{pending=null}
 const code=url.searchParams.get('code');if(pending&&pending.state===url.searchParams.get('state')&&url.searchParams.get('guest')==='1')return redirect(safePath(pending.next),[PENDING+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0']);
 if(!pending||!code||pending.state!==url.searchParams.get('state'))return new Response('Sign-in expired. Return to Astro Express and sign in again.',{status:400})
 const exchange=await env.BALAGAN.fetch(new Request(HUB+'/api/exchange',{method:'POST',headers:{'X-Balagan-Game':GAME,'X-Balagan-Code':code,'X-Balagan-Proof':pending.verifier}}))
 if(!exchange.ok)return new Response('Sign-in expired. Return to Astro Express and sign in again.',{status:401})
 const data=await exchange.json();if(typeof data.token!=='string'||!Number.isSafeInteger(data.expiresAt))return new Response('Could not verify sign-in.',{status:502})
 const age=Math.max(0,Math.min(data.expiresAt-Math.floor(Date.now()/1000),220*86400));if(!age)return new Response('Sign-in expired.',{status:401})
 return redirect(safePath(pending.next),[PENDING+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0',SESSION+'='+data.token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age])
}
async function gameUser(request,env){const token=cookie(request,SESSION);if(!token)return null;const res=await env.BALAGAN.fetch(new Request(HUB+'/api/session',{headers:{'X-Balagan-Game':GAME,Authorization:'Bearer '+token}}));return res.ok?res.json():null}

export {auth,gameUser};

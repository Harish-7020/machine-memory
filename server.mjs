import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const files = new Map([['/', 'index.html'], ['/style.css','style.css'], ['/app.js','app.js'], ['/core.mjs','core.mjs'],
  ['/hevy-history.mjs','hevy-history.mjs'],['/hevy-view.mjs','hevy-view.mjs'],['/hevy.css','hevy.css'],
  ['/dashboard.mjs','dashboard.mjs'],['/dashboard-view.mjs','dashboard-view.mjs'],['/dashboard.css','dashboard.css'],
  ['/targets.mjs','targets.mjs'],['/target-view.mjs','target-view.mjs'], ['/mark.svg','mark.svg'],['/manifest.webmanifest','manifest.webmanifest']]);
const types = {html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
const nonce = () => randomBytes(32).toString('hex');
const failure = (status, message) => Object.assign(new Error(message), {status});

export function makeServer({port=3977, request=fetch, clientId=process.env.HEVY_CLIENT_ID, clientSecret=process.env.HEVY_CLIENT_SECRET}={}) {
  const origin='http://localhost:'+port, callback=origin+'/oauth/callback';
  const sessions = new Map();
  const cleanup=setInterval(()=>{
    for (const [id,s] of sessions) if(s.until<Date.now()) sessions.delete(id);
  },60000).unref();

  // Only short, known error categories can cross the callback redirect.
  const grantError=reason=>Object.assign(failure(401,'Hevy authorization failed. Please reconnect.'),{reason});
  async function grant(s, fields){
    const res=await request('https://hevy.com/api/token',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      body:new URLSearchParams({...fields,client_id:s.clientId,client_secret:s.clientSecret})
    });
    const t=await res.json().catch(()=>null);
    if(!res.ok){
      if(res.status===429)throw grantError('busy');
      if(res.status>=500)throw grantError('unavailable');
      if(t?.error==='invalid_grant')throw grantError('expired');
      if(t?.error==='invalid_client'||res.status===401)throw grantError('credentials');
      throw grantError('rejected');
    }
    if(!t?.access_token||!t.refresh_token)throw grantError('response');
    s.token={access:t.access_token,refresh:t.refresh_token,expires:Date.now()+Number(t.expires_in||3600)*1000};
    if(t.user_id) s.uid=t.user_id;
    if(t.username) s.name=t.username;
  }
  async function refresh(s,old){
    if(s.token!==old) return;
    if(!s.pending) s.pending=grant(s,{grant_type:'refresh_token',refresh_token:old.refresh})
      .catch(e=>{s.token=null;throw e}).finally(()=>{s.pending=null});
    await s.pending;
  }
  async function workouts(s,page){
    if(!s.token) throw failure(401,'Connect Hevy first.');
    if(s.token.expires<Date.now()+45000) await refresh(s,s.token);
    const get=token=>request('https://api.hevyapp.com/v1/workouts?page='+page+'&pageSize=10',{
      headers:{Authorization:'Bearer '+token.access},signal:AbortSignal.timeout(12000),redirect:'error'
    });
    let token=s.token, res=await get(token);
    if(res.status===401){await refresh(s,token);res=await get(s.token)}
    if([401,403].includes(res.status)){
      s.token=null;
      throw failure(401,'Check the read-workout permission and reconnect.');
    }
    if(res.status===429) throw failure(429,'Hevy is busy. Try again in a minute.');
    if(!res.ok) throw failure(502,'Hevy could not load your workouts.');
    const data=await res.json();
    if(!Array.isArray(data?.workouts)) throw failure(502,'Unexpected Hevy workout format.');
    return {pages:Number(data.page_count||1),workouts:data.workouts.map(w=>({
      id:w.id,title:w.title,date:w.start_time,exercises:(w.exercises||[]).map((x,i)=>({
        title:String(x.title||'Exercise'),template:x.exercise_template_id,key:w.id+'/'+i,sets:(x.sets||[]).map(set=>({kg:set.weight_kg,reps:set.reps,rpe:set.rpe,type:set.type,
          meters:set.distance_meters,seconds:set.duration_seconds}))
      }))
    }))};
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'");
    const json=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
    const go=url=>{res.writeHead(303,{Location:url});res.end()};
    try{
      if(req.headers.host!=='localhost:'+port) return json(403,{error:'Use '+origin});
      const u=new URL(req.url,origin),path=u.pathname;
      if(req.method==='GET'&&files.has(path)){
        const name=files.get(path),file=await readFile(new URL(name,import.meta.url));
        res.writeHead(200,{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8'});
        return res.end(file);
      }
      const cookie=req.headers.cookie?.match(/(?:^|; *)mm=([a-f0-9]{64})(?:;|$)/)?.[1];
      let s=sessions.get(cookie);
      if(s?.until<Date.now()){sessions.delete(cookie);s=null}
      const bind=session=>{
        const id=nonce();
        if(cookie) sessions.delete(cookie);
        sessions.set(id,session);
        res.setHeader('Set-Cookie','mm='+id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800');
      };
      if(req.method==='GET'&&path==='/oauth/callback'){
        const state=s?.state;
        if(!state||state.value!==u.searchParams.get('state')||state.until<Date.now()) return go('/?auth=invalid');
        delete s.state;
        const code=u.searchParams.get('code');
        if(!code||u.searchParams.has('error'))return go('/?auth=cancelled');
        try{
          await grant(s,{grant_type:'authorization_code',code});
          if(sessions.get(cookie)!==s)return go('/?auth=invalid');
          bind(s);return go('/?auth=connected');
        }catch(error){
          const reasons=['busy','unavailable','expired','credentials','rejected','response'];
          return go('/?auth='+(reasons.includes(error?.reason)?error.reason:'network'));
        }
      }
      if(!path.startsWith('/api/')||req.headers['x-machine-memory']!=='1')return json(404,{error:'Unknown route'});
      if(req.method==='GET'&&path==='/api/status'){
        if(!s){s={until:Date.now()+28800000,clientId,clientSecret};bind(s)}
        return json(200,{connected:!!s.token,configured:!!(s.clientId&&s.clientSecret),name:s.token?s.name:null,callback});
      }
      if(!s)return json(401,{error:'Session expired. Reload to start again.'});
      if(req.method==='GET'&&path==='/api/workouts'){
        const page=Number(u.searchParams.get('page')||1);
        if(!Number.isSafeInteger(page)||page<1)return json(400,{error:'Invalid page'});
        const data=await workouts(s,page);
        if(!s.token||s.until<Date.now()||sessions.get(cookie)!==s)return json(401,{error:'Session ended. Reconnect to Hevy.'});
        return json(200,data);
      }
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{error:'Invalid origin'});
      if(path==='/api/disconnect'){
        sessions.delete(cookie);res.setHeader('Set-Cookie','mm=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
        return json(200,{ok:true});
      }
      if(path==='/api/connect'){
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>8192)throw failure(413,'Input too large')}
        let data;
        try{data=JSON.parse(body)}catch{throw failure(400,'Check the configuration.')}
        if(data.id&&data.secret){s.clientId=String(data.id).trim();s.clientSecret=String(data.secret).trim()}
        if(!s.clientId||!s.clientSecret)return json(400,{error:'Enter both OAuth credentials.'});
        s.state={value:nonce(),until:Date.now()+600000};
        const params=new URLSearchParams({client_id:s.clientId,redirect_uri:callback,state:s.state.value});
        return json(200,{url:'https://hevy.com/oauth/authorize?'+params});
      }
      json(404,{error:'Unknown route'});
    }catch(e){json(e.status||502,{error:e.status?e.message:'Unable to reach Hevy. Check your connection and retry.'})}
  });
  server.once('close',()=>clearInterval(cleanup));
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  makeServer().listen(3977,'127.0.0.1',()=>console.log('Machine Memory running at http://localhost:3977'));
}
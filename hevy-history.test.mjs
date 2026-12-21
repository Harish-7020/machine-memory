import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {makeServer} from './server.mjs';
import {historyDashboard,mergePage,readHistory,workoutStats} from './hevy-history.mjs';
import {exampleHistory} from './hevy-view.mjs';
import {samples} from './core.mjs';

const now=new Date(2026,2,12,15);
const when=n=>{
  const day=new Date(now);
  day.setDate(day.getDate()-n);
  day.setHours(12,0,0,0);
  return day.toISOString();
};
const exercise=(title,template,...sets)=>({title,template,sets});
const press=exercise('Press','e1',{kg:25,reps:10},{kg:30,reps:6});
const workout=(id,days,exercises=[press])=>({id,title:'Session',date:when(days),exercises});
const page=(n,pages=3)=>({pages,workouts:[workout('w'+n,n)]});
const fresh=()=>new AbortController().signal;

test('count sets, all-day activity and volume without inventing missing weights',()=>{
  const w=workout('w',1,[press,exercise('Other','e2',{kg:0,reps:12},{seconds:60,meters:100},
    {reps:15,kg:null},{kg:50,reps:null},{type:'warmup',kg:2.5,reps:8})]);
  assert.deepEqual(workoutStats(w),{sets:7,volume:450,reps:51});
  const data=historyDashboard([w,workout('b',1,[])],{now});
  assert.deepEqual(data.summary,{days:1,workouts:2,sets:7,volume:450});
  assert.equal(data.buckets[3].workouts,2);
  assert.equal(data.buckets[3].volume,450);
});

test('current and prior windows use inclusive local dates across DST',()=>{
  for(const days of [7,28,84]){
    const rows=[0,days-1,days,2*days-1,2*days].map(d=>workout('w'+d,d));
    const result=historyDashboard(rows,{days,now});
    assert.deepEqual(result.summary,{days:2,workouts:2,sets:4,volume:860});
    assert.deepEqual(result.previous,result.summary);
    assert.equal(result.buckets.length,days===7?7:days/7);
    assert.equal(result.buckets.at(0).workouts,1);
    assert.equal(result.buckets.at(-1).workouts,1);
  }
});

test('all loaded uses bounded buckets and no comparison with unobserved history',()=>{
  const rows=[workout('old',900),workout('recent',0),workout('other',400)];
  const data=historyDashboard(rows,{days:0,now});
  assert.ok(data.buckets.length<=12);
  assert.equal(data.previous,null);
  assert.equal(data.buckets.reduce((n,b)=>n+b.sets,0),6);
  assert.deepEqual(data.current.map(w=>w.id),['recent','other','old']);
  assert.equal(historyDashboard([],{days:0,now}).summary.days,0);
  assert.throws(()=>historyDashboard([],{days:-1,now}),/period/);
});

test('manual gym grouping never infers a venue from the title or touches source objects',()=>{
  const rows=[workout('a',0),workout('b',1),workout('c',2)];
  rows[2].title='North';
  const copy=structuredClone(rows);
  const groups=new Map([['a','North'],['b','South']]);
  const data=historyDashboard(rows,{gym:'North',groups,now});
  assert.deepEqual(data.current,[rows[0]]);
  assert.equal(historyDashboard(rows,{groups,now}).summary.workouts,3);
  assert.equal(historyDashboard(rows,{gym:'North',now}).current.length,0);
  assert.deepEqual(rows,copy);
});

test('group exercises by template, count repeated blocks once per workout and preserve all sets',()=>{
  const rows=[workout('a',0,[press,press,exercise('Press','e2',{kg:30,reps:2})]),
    workout('b',1,[exercise('Press renamed','e1',{kg:20,reps:10})])];
  const data=historyDashboard(rows,{now});
  assert.equal(data.exercises.length,2);
  assert.deepEqual(data.exercises.map(x=>[x.visits.length,x.sets]),[[2,5],[1,1]]);
  assert.strictEqual(data.exercises[0].visits[0].workout,rows[0]);
  assert.equal(data.exercises[0].visits[0].sets.length,4);
  assert.equal(press.sets.length,2);
});

test('ignore duplicate IDs, missing dates and future workouts without losing zero-load rows',()=>{
  const rows=[workout('dup',1),workout('dup',1),workout('future',-1),{...workout('bad',0),date:'invalid'}];
  const batch=mergePage(null,{pages:2,workouts:rows},1);
  assert.equal(batch.skipped,1);
  const result=historyDashboard(batch.workouts,{now});
  assert.equal(result.summary.workouts,1);
  assert.throws(()=>mergePage(batch,page(3),3),/page/);
  assert.throws(()=>mergePage(null,{pages:0},1),/page/);
});

test('page loading stops at a batch boundary and deduplicates overlapping pages on resume',async()=>{
  const calls=[];
  const read=async n=>{calls.push(n);return {pages:7,workouts:[...page(n).workouts,workout('repeat',8)]}};
  const first=await readHistory({read,signal:fresh()});
  assert.equal(first.page,5);
  assert.equal(first.workouts.length,6);
  const full=await readHistory({history:first,read,signal:fresh()});
  assert.equal(full.workouts.length,8);
  assert.deepEqual(calls,[1,2,3,4,5,6,7]);
  assert.equal(first.workouts.length,6);
});

test('a failed page keeps progress and retry resumes from the same page',async()=>{
  let partial=null;
  await assert.rejects(readHistory({signal:fresh(),onPage:h=>partial=h,read:async n=>{
    if(n===2)throw Error('Please retry');
    return page(n);
  }}),/retry/);
  assert.equal(partial.page,1);
  const full=await readHistory({history:partial,read:async n=>page(n),signal:fresh()});
  assert.equal(full.workouts.length,3);
});

test('a late response after leaving the dashboard cannot repopulate the view',async()=>{
  const controller=new AbortController();
  const updates=[];
  await assert.rejects(readHistory({signal:controller.signal,onPage:h=>updates.push(h),read:async n=>{
    controller.abort();return page(n);
  }}),{name:'AbortError'});
  assert.equal(updates.length,0);
});

test('practice preview uses only sample rows and never includes machine notes or drafts',()=>{
  const local=samples(now);
  local[0].note='private setup';local[0].sessions[0].memo='private note';
  local[0].drafts={true:[{kg:900}]};
  const before=structuredClone(local);
  const data=exampleHistory(local);
  assert.equal(data.length,20);
  assert.deepEqual(historyDashboard(data,{now}).summary,{days:15,workouts:16,sets:56,volume:19332.5});
  assert.doesNotMatch(JSON.stringify(data),/private|drafts/);
  assert.deepEqual(before,local);
});

// Simulate the Hevy service only. The app's OAuth, workout router and aggregator all run.
function serverFixture(response,tokenResponse){
  const methods=[];
  const server=makeServer({clientId:'example',clientSecret:'test-only',request:async(url,options)=>{
    if(url==='https://hevy.com/api/token'){
      assert.equal(options.method,'POST');
      if(tokenResponse)return tokenResponse();
      return Response.json({access_token:'token',refresh_token:'refresh',expires_in:3600});
    }
    const u=new URL(url);
    methods.push([options.method??'GET',u.origin+u.pathname,Number(u.searchParams.get('page'))]);
    return response(Number(u.searchParams.get('page')));
  }});
  let cookie='';
  async function call(url,method='GET'){
    const req=Object.assign(Readable.from(method==='POST'?['{}']:[]),{url,method,headers:{
      host:'localhost:3977',origin:'http://localhost:3977','content-type':'application/json','x-machine-memory':'1',cookie
    }});
    const result={};
    await server.listeners('request')[0](req,{
      setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},
      writeHead(code,fields){result.code=code;result.location=fields.Location},
      end(body){if(body)result.body=JSON.parse(body)}
    });
    return result;
  }
  async function login(){
    await call('/api/status');
    const state=new URL((await call('/api/connect','POST')).body.url).searchParams.get('state');
    assert.equal((await call('/oauth/callback?code=test&state='+state)).location,'/?auth=connected');
  }
  return {server,login,call,methods};
}
test('OAuth through dashboard uses GET for every workout page and strips private fields',async t=>{
  const {server,login,call,methods}=serverFixture(n=>Response.json({page_count:2,workouts:[{
    id:'w'+n,start_time:when(n),title:'Session',description:'private',exercises:[{
      title:'Press',exercise_template_id:'e1',notes:'private',sets:[{weight_kg:20,reps:5,rpe:8}]
    }]
  }]}));
  t.after(()=>server.close());
  await login();
  const history=await readHistory({read:async n=>(await call('/api/workouts?page='+n)).body,signal:fresh()});
  assert.deepEqual(methods,[1,2].map(n=>['GET','https://api.hevyapp.com/v1/workouts',n]));
  assert.doesNotMatch(JSON.stringify(history),/private|token|refresh|test-only/);
  const data=historyDashboard(history.workouts,{now});
  assert.equal(data.exercises[0].key,'id:e1');
  assert.deepEqual(data.summary,{days:2,workouts:2,sets:2,volume:200});
  assert.equal((await call('/api/workouts','POST')).code,404);
  assert.equal((await call('/api/workouts','DELETE')).code,403);
  assert.equal(methods.length,2);
});

test('disconnect discards a pending workout response before returning any history',async t=>{
  const started=Promise.withResolvers(),done=Promise.withResolvers();
  const {server,login,call}=serverFixture(()=>{started.resolve();return done.promise});
  t.after(()=>server.close());
  await login();
  const pending=call('/api/workouts');
  await started.promise;
  await call('/api/disconnect','POST');
  done.resolve(Response.json({page_count:1,workouts:[{id:'private'}]}));
  const result=await pending;
  assert.equal(result.code,401);
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test('combine fractional volume before rounding for display',()=>{
  const exercises=[exercise('Row','row',{kg:7.5,reps:3})];
  const data=historyDashboard([workout('a',2,exercises),workout('b',1,exercises)],{now});
  assert.equal(data.summary.volume,45);
  assert.equal(data.buckets.at(-1).volume,45);
});

test('authorization failures expose only safe recovery categories and never fetch workouts',async t=>{
  const bad=(status,error)=>()=>Response.json({error,error_description:'private token details'},{status});
  for(const [reason,reply] of [
    ['credentials',bad(401,'invalid_client')],['expired',bad(400,'invalid_grant')],
    ['rejected',bad(400,'some unknown private text')],['busy',bad(429,'rate_limit')],
    ['unavailable',bad(502,'service_unavailable')],['response',()=>new Response('private text')],
    ['network',()=>{throw Object.assign(Error('private info'),{reason:'private'})}]
  ]){
    const {server,call,methods}=serverFixture(()=>assert.fail('Unexpected workout request'),reply);
    t.after(()=>server.close());
    await call('/api/status');
    const state=new URL((await call('/api/connect','POST')).body.url).searchParams.get('state');
    const result=await call('/oauth/callback?code=test&state='+state);
    assert.equal(result.location,'/?auth='+reason);
    assert.equal((await call('/api/status')).body.connected,false);
    assert.equal((await call('/api/workouts')).code,401);
    assert.equal(methods.length,0);
  }
});

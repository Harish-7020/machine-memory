import test from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from './server.mjs';
import {validate,emptyRows,hasPlates,record,samples,chartValues,findMachines,repeatRows,filterWorkouts,describeSet} from './core.mjs';
import {Readable} from 'node:stream';
test('Pair identifiers, absent side and independent scales',()=>{
  const rows=[...emptyRows(true),...emptyRows(true,2)];
  assert.deepEqual(rows.map(r=>r.id),['L1','R1','L2','R2']);
  Object.assign(rows[0],{kg:'20.5',reps:'10',rpe:'8.5',rir:'0'});
  assert.deepEqual(validate(rows),[{id:'L1',kg:20.5,reps:10,rpe:8.5,rir:0}]);
  assert.deepEqual(validate([{...rows[0],rpe:'',rir:''}])[0].rpe,null);
  assert.equal(validate([{...rows[0],kg:'0'}])[0].kg,0);
});
test('Reject malformed set inputs, including hidden effort fields',()=>{
  const r={id:'R1',kg:12,reps:10,rpe:8,rir:1};
  for(const bad of [{reps:0},{kg:''},{kg:-1},{reps:1.3},{rpe:10.5},{rpe:7.2},{rir:-1},{rir:1.2}])
    assert.throws(()=>validate([{...r,...bad}]));
  assert.throws(()=>validate(emptyRows(false)));
});
test('Plate dependency and separate peak loads',()=>{
  assert.ok(hasPlates('Plate-loaded'));assert.ok(hasPlates('Barbell / plates'));
  assert.equal(hasPlates('Pin-loaded'),false);
  const m=samples();
  assert.notEqual(record(m[0].sessions,'L').kg,record(m[2].sessions,'L').kg);
  assert.equal(record(m[0].sessions,'R').reps,12);
  assert.equal(record(m[0].sessions,''),undefined);
});
function harness({apiStatus=200}={}){
  let cookie='',calls=[];
  const server=makeServer({clientId:'test-id',clientSecret:'test-secret',request:async(url,options)=>{
    if(url==='https://hevy.com/api/token'){
      const params=Object.fromEntries(options.body);
      calls.push(params.grant_type);
      assert.equal(params.client_secret,'test-secret');
      const first=params.grant_type==='authorization_code';
      if(!first)assert.equal(params.refresh_token,'refresh1');
      return Response.json({access_token:first?'access1':'access2',refresh_token:first?'refresh1':'refresh2',expires_in:first?1:3600,user_id:'u1',username:'tester'});
    }
    assert.equal(options.method??'GET','GET');
    if(apiStatus!==200)return new Response(null,{status:apiStatus});
    assert.equal(options.headers.Authorization,'Bearer access2');
    assert.equal(url,'https://api.hevyapp.com/v1/workouts?page=1&pageSize=10');
    return Response.json({page_count:2,workouts:[{id:'w1',title:'Workout',description:'private',exercises:[{title:'Row',sets:[{weight_kg:40,reps:8,rpe:9}]}]}]});
  }});
  async function call(url,body,headers={}){
    const req=Readable.from(body?[JSON.stringify(body)]:[]);
    Object.assign(req,{url,method:body?'POST':'GET',headers:{host:'localhost:3977',origin:'http://localhost:3977','content-type':'application/json','x-machine-memory':'1',cookie,...headers}});
    const out={};
    await server.listeners('request')[0](req,{
      setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},
      writeHead(status,fields){out.status=status;out.redirect=fields.Location},
      end(body){if(body)out.data=JSON.parse(body)}
    });
    return out;
  }
  return {call,calls,server};
}
test('OAuth state, server exchange, concurrent refresh, workout fields and disconnect',async()=>{
  const {call,calls,server}=harness();
  const s=await call('/api/status');assert.equal(s.data.connected,false);
  assert.equal((await call('/api/connect',{}, {origin:'https://other.example'})).status,403);
  const auth=new URL((await call('/api/connect',{})).data.url);
  assert.equal(auth.searchParams.get('redirect_uri'),s.data.callback);
  assert.ok(!auth.href.includes('test-secret'));
  const cb='/oauth/callback?code=test&state='+auth.searchParams.get('state');
  assert.equal((await call(cb+'x')).redirect,'/?auth=invalid');
  assert.equal((await call(cb)).redirect,'/?auth=connected');
  assert.equal((await call(cb)).redirect,'/?auth=invalid');
  const result=await Promise.all([call('/api/workouts'),call('/api/workouts')]);
  assert.deepEqual(calls,['authorization_code','refresh_token']);
  assert.equal(result[0].data.workouts[0].exercises[0].sets[0].kg,40);
  assert.ok(!JSON.stringify(result).includes('private'));
  assert.equal((await call('/api/disconnect',{})).status,200);
  assert.equal((await call('/api/workouts')).status,401);
  server.close();
});
test('Deny untrusted hosts, unrequested files and declined OAuth',async()=>{
  const {call,calls,server}=harness();
  assert.equal((await call('/server.mjs')).status,404);
  assert.equal((await call('/api/status',null,{host:'other.example'})).status,403);
  await call('/api/status');
  const state=new URL((await call('/api/connect',{})).data.url).searchParams.get('state');
  assert.equal((await call('/oauth/callback?error=access_denied&state='+state)).redirect,'/?auth=cancelled');
  assert.equal(calls.length,0);
  server.close();
});

test('Search combines workout and exercise words without changing the original rows',()=>{
  const w=[{title:'Upper A',exercises:[{title:'Péctoral fly'},{title:'Incline press'}]},{title:'Lower',exercises:[]}];
  assert.equal(filterWorkouts(w,'  UPPER  pec ')[0].exercises.length,1);
  assert.equal(filterWorkouts(w,'fly lower').length,0);
  assert.deepEqual(filterWorkouts(w,' '),w);
  assert.equal(w[0].exercises.length,2);
});
test('Set display preserves zeros, warm-ups, missing data and effort',()=>{
  assert.equal(describeSet({kg:0,reps:10,type:'warmup'}),'Warm-up · 0 kg · 10 reps');
  assert.equal(describeSet({kg:12.5,reps:8,rpe:8.5}),'12.5 kg · 8 reps · RPE 8.5');
  assert.equal(describeSet({kg:null,reps:null,rpe:null}),'');
  assert.equal(describeSet({type:'failure',reps:7}),'Failure · 7 reps');
});
test('Reject missing authorization and invalid pages before contacting Hevy',async()=>{
  const {call,calls,server}=harness();
  await call('/api/status');
  for(const page of ['0','-1','bad','1.5'])assert.equal((await call('/api/workouts?page='+page)).status,400);
  assert.equal((await call('/api/workouts')).status,401);
  assert.equal(calls.length,0);
  server.close();
});
for(const [apiStatus,want] of [[403,401],[429,429],[503,502]]){
  test('Handle '+apiStatus+' without returning provider credentials',async()=>{
    const {call,server}=harness({apiStatus});
    await call('/api/status');
    const state=new URL((await call('/api/connect',{})).data.url).searchParams.get('state');
    await call('/oauth/callback?code=test&state='+state);
    const res=await call('/api/workouts');
    assert.equal(res.status,want);
    assert.doesNotMatch(JSON.stringify(res),/access[12]|refresh[12]|test-secret/);
    assert.equal((await call('/api/status')).data.connected,apiStatus!==403);
    server.close();
  });
}

test('Repeat fills blank kg and reps and keeps the current session independent',()=>{
  const source=samples()[0].sessions[0];
  const rows=emptyRows(true);
  Object.assign(rows[0],{kg:'27.5',rpe:'9',rir:'0'});
  const next=repeatRows(rows,source);
  assert.equal(next.length,4);
  assert.deepEqual(next[0],{id:'L1',kg:'27.5',reps:11,rpe:'9',rir:'0'});
  assert.deepEqual(next[3],{id:'R2',kg:30,reps:11,rpe:'',rir:''});
  assert.equal(rows[0].reps,'');
  assert.equal(source.rows[0].kg,30);
});
test('A missing side stays empty and a real zero load is preserved',()=>{
  const one={uni:true,rows:[{id:'R2',kg:0,reps:15}]};
  const next=repeatRows([],one);
  assert.equal(next.length,4);
  assert.deepEqual(next.slice(0,2),emptyRows(true));
  assert.equal(next[2].kg,'');
  assert.equal(next[3].kg,0);
  assert.deepEqual(chartValues(one,'load'),[null,0]);
  assert.deepEqual(chartValues(one,'reps'),[null,15]);
});
test('Rep totals and peak values respond to changes in historic rows',()=>{
  const s=samples()[0].sessions[0];
  assert.deepEqual(chartValues(s,'reps'),[21,23]);
  s.rows[0].reps=14;
  s.rows[0].kg=27.5;
  assert.deepEqual(chartValues(s,'reps'),[24,23]);
  assert.deepEqual(chartValues(s,'load'),[30,30]);
  const both=samples()[1].sessions[0];
  assert.deepEqual(chartValues(both,'reps'),[21]);
  assert.equal(repeatRows([],both).length,2);
});
test('Finder distinguishes stations, brands and gyms regardless of word order',()=>{
  const list=samples();
  assert.equal(findMachines(list,' 03 Riverside leg ')[0].brand,'Nautilus');
  assert.equal(findMachines(list,'hammer DOWNTOWN')[0].station,'01');
  assert.equal(findMachines(list,'leg extension').length,2);
  assert.equal(findMachines(list,'absent').length,0);
  assert.equal(findMachines(list,'').length,list.length);
});

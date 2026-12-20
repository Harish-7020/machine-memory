import test from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from './server.mjs';
import {copyAcross,activateMachine,switchMode,prepareMachine,pinnedFirst,makeSession,matchedReps,validate,emptyRows,hasPlates,record,samples,chartValues,findMachines,repeatRows,filterWorkouts,describeSet} from './core.mjs';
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
    return Response.json({page_count:2,workouts:[{id:'w1',title:'Workout',description:'private',exercises:[{title:'Row',sets:[{weight_kg:40,reps:8,rpe:9},{duration_seconds:82,distance_meters:350}]}]}]});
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
  assert.equal(describeSet(result[0].data.workouts[0].exercises[0].sets[1]),'350 m · 1 min 22 s');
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

test('Extra spaces, pasted dashes and accents do not cause false empty states',()=>{
  const machines=samples();
  const workouts=[{title:'Leg day',exercises:[{title:'Leg Extension (Machine)'}]}];
  for(const q of ['leg   EXTENSION','  Leg–Extension  ','lég    extension']){
    assert.equal(filterWorkouts(workouts,q)[0].exercises.length,1);
    assert.equal(findMachines(machines,q).length,2);
  }
  assert.equal(findMachines(machines,'pin loaded').length,2);
  assert.equal(findMachines(machines,'  ').length,machines.length);
});
test('Pinning works across gyms and does not rewrite inventory order',()=>{
  const list=samples();
  list[2].pinned=true;list[3].pinned=true;
  assert.deepEqual(pinnedFirst(list).map(x=>x.id),['example2','example3','example0','example1']);
  assert.equal(findMachines(list,'leg')[0],list[2]);
  list[2].pinned=false;list[3].pinned=false;
  assert.deepEqual(pinnedFirst(list).map(x=>x.id),samples().map(x=>x.id));
});
test('Mode switch preserves the profile and isolates old and new drafts',()=>{
  const m=samples()[1];
  m.today='Bumper';prepareMachine(m);
  m.draftNotes.false='   Change grip   ';
  switchMode(m,true);
  assert.equal(m.defaultUni,false);
  const next=makeSession(m,[{id:'L1',kg:10,reps:4}],1,'today');
  assert.equal(next.plate,m.plate);assert.equal(next.memo,'');
  m.draftNotes.true='Unilateral only';m.draftPlates.true='Mixed';
  switchMode(m,false);
  const old=makeSession(m,[{id:'1',kg:30,reps:6,rir:0}],2,'today');
  assert.equal(old.plate,'Bumper');assert.equal(old.memo,'Change grip');
  assert.equal(old.rows[0].rir,0);
  assert.equal(m.draftNotes.true,'Unilateral only');
  assert.equal(m.draftPlates.true,'Mixed');
  assert.equal(m.today,undefined);
});
test('Selecting a station uses its default unless a draft is in progress',()=>{
  const m=samples()[1];
  switchMode(m,true);activateMachine(m);assert.equal(m.uni,false);
  switchMode(m,true);m.drafts={true:emptyRows(true)};m.drafts.true[0].rir=0;
  activateMachine(m);assert.equal(m.uni,true);
  m.drafts.true=emptyRows(true);activateMachine(m);assert.equal(m.uni,false);
});
test('Only same-number, equal-load pairs count and order is irrelevant',()=>{
  const s={uni:true,rows:[
    {id:'R2',kg:25,reps:10},{id:'L1',kg:25,reps:12},
    {id:'L3',kg:25,reps:20},{id:'R3',kg:30,reps:8},
    {id:'R4',kg:0,reps:8},{id:'L4',kg:0,reps:6}
  ]};
  assert.deepEqual(matchedReps(s),{matched:1,skipped:3,left:6,right:8});
  s.rows[3].kg=25;
  assert.deepEqual(matchedReps(s),{matched:2,skipped:2,left:26,right:16});
  assert.equal(matchedReps({uni:false}),null);
});
test('Duration and distance alone are meaningful Hevy sets',()=>{
  assert.equal(describeSet({seconds:30}),'30 s');
  assert.equal(describeSet({seconds:3605,meters:5000}),'5000 m · 1 h 5 s');
  assert.equal(describeSet({meters:0,seconds:60}),'0 m · 1 min');
  assert.equal(describeSet({seconds:null,meters:null}),'');
});

test('Copy in either direction keeps zero load and never copies effort or overwrites values',()=>{
  const rows=[...emptyRows(true),...emptyRows(true,2)];
  Object.assign(rows[1],{kg:0,reps:'8',rir:0,rpe:10});
  Object.assign(rows[0],{reps:'10',rir:'2'});
  Object.assign(rows[2],{kg:'12.5',reps:9,rpe:8});
  assert.equal(copyAcross(rows,'R'),1);
  assert.deepEqual(rows[0],{id:'L1',kg:0,reps:'10',rpe:'',rir:'2'});
  assert.equal(copyAcross(rows,'L'),2);
  assert.deepEqual(rows[3],{id:'R2',kg:'12.5',reps:9,rpe:'',rir:''});
  assert.equal(copyAcross(rows,'L'),0);
  assert.deepEqual(rows[1],{id:'R1',kg:0,reps:'8',rir:0,rpe:10});
});
test('Copy only targets a matching pair, even with a missing side or reversed row order',()=>{
  const rows=[{id:'R2',kg:20,reps:7},{id:'L1',kg:'',reps:''},{id:'L2',kg:15,reps:''}];
  assert.equal(copyAcross(rows,'R'),1);
  assert.deepEqual(rows[1],{id:'L1',kg:'',reps:''});
  assert.deepEqual(rows[2],{id:'L2',kg:15,reps:7});
});

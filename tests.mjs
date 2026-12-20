import {canAddLoad,goalKey,matchingSession,nextTarget,readGoal,targetScore,targetWeights} from './targets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from './server.mjs';
import {copyAcross,activateMachine,switchMode,prepareMachine,pinnedFirst,makeSession,matchedReps,validate,emptyRows,hasPlates,machineRecords,improvement,samples,chartValues,findMachines,repeatRows,filterWorkouts,describeSet} from './core.mjs';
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
  const a=machineRecords(m[0]),b=machineRecords(m[2]);
  assert.notEqual(a.tracks[0].top.best.kg,b.tracks[0].top.best.kg);
  assert.equal(a.tracks[1].top.best.reps,12);
  assert.deepEqual(a.tracks.map(t=>t.side),['L','R']);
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

test('Rep goals accept fractional kg steps, fixed rep counts and reps only',()=>{
  assert.deepEqual(readGoal('8','12',''),{min:8,max:12,step:0});
  assert.deepEqual(readGoal('10','10','1.125'),{min:10,max:10,step:1.125});
  for(const bad of [[0,9],[9,8],[3.5,8],[5,8,-1],[5,8,0.0001],[5,8,Infinity],['',10],['a','b']])
    assert.throws(()=>readGoal(...bad));
});
test('Goals are opt-in per machine, mode and profile, and require matching history',()=>{
  const [m,,sameName]=samples();
  assert.equal(nextTarget(sameName),null);
  sameName.goals=structuredClone(m.goals);
  assert.equal(nextTarget(sameName).rows[0].kg,25);
  assert.equal(nextTarget(m).rows[0].kg,30);
  switchMode(m,false);
  assert.equal(nextTarget(m),null);
  m.goals[goalKey(m)]=readGoal(8,9,1);
  assert.equal(nextTarget(m),null);
  switchMode(m,true);
  assert.equal(nextTarget(m).kind,'reps');
  m.sessions.forEach(s=>s.profile=m.profile);
  m.profile='Cable stack';
  assert.equal(matchingSession(m),undefined);
  assert.equal(nextTarget(m),null);
});
test('Target and reuse choose the newest matching plates and mode',()=>{
  const m=prepareMachine(samples()[1]);
  m.sessions[0].plate='Bumper';
  m.sessions[1].uni=true;
  assert.equal(matchingSession(m),m.sessions[2]);
  assert.equal(nextTarget(m).rows[0].kg,45);
  m.draftPlates.false='Bumper';
  assert.equal(matchingSession(m),m.sessions[0]);
  assert.equal(nextTarget(m).rows[0].kg,47.5);
  m.draftPlates.false='Calibrated steel';
  assert.equal(nextTarget(m),null);
  assert.equal(matchingSession(m),undefined);
});
test('Rep progression changes one lowest row per side without inventing a missing side',()=>{
  const m=samples()[0],src=m.sessions[0],before=structuredClone(src);
  const plan=nextTarget(m);
  assert.deepEqual(plan.rows.map(r=>[r.id,r.reps]),[['L1',11],['R1',12],['L2',11],['R2',12]]);
  assert.deepEqual(src,before);
  assert.equal('rpe' in plan.rows[0],false);
  src.rows=src.rows.filter(r=>r.id.startsWith('R'));
  assert.deepEqual(nextTarget(m).rows.map(r=>r.id),['R1','R2']);
  assert.deepEqual(nextTarget(m).rows.map(r=>r.reps),[12,12]);
});
test('Bilateral progression uses exactly one extra rep and preserves all other sets',()=>{
  const m=samples()[1];
  m.goals[goalKey(m)]=readGoal(8,12,2.5);
  for(const row of m.sessions[0].rows)row.reps=7;
  assert.deepEqual(nextTarget(m).rows,[{id:'1',kg:45,reps:8},{id:'2',kg:45,reps:7}]);
});
test('Either maximum effort signal prevents rep and weight increases, including RIR zero',()=>{
  for(const m of samples().slice(0,2)){
    const last=m.sessions[0],r=last.rows[0];
    r.rir=0;r.rpe=7;
    assert.equal(nextTarget(m).kind,'repeat');
    r.rir=3;r.rpe=10;
    assert.equal(nextTarget(m).kind,'repeat');
    assert.deepEqual(nextTarget(m).rows,last.rows.map(({id,kg,reps})=>({id,kg,reps})));
    r.rir=null;r.rpe=null;
    assert.notEqual(nextTarget(m).kind,'repeat');
  }
});
test('A load step needs equal loads, complete pairs and a configured increment',()=>{
  const m=samples()[0],src=m.sessions[0];
  for(const row of src.rows)row.reps=12;
  assert.equal(nextTarget(m).kind,'load');
  assert.ok(nextTarget(m).rows.every(r=>r.kg===35&&r.reps===8));
  src.rows[0].kg=25;
  assert.equal(nextTarget(m).kind,'repeat');
  src.rows[0].kg=30;
  const side=src.rows.pop();
  assert.equal(nextTarget(m).kind,'repeat');
  src.rows.push(side);
  m.goals[goalKey(m)].step=0;
  assert.equal(nextTarget(m).kind,'repeat');
});
test('Reps-only profiles do not turn a higher assistance value into a weight target',()=>{
  for(const profile of ['Assisted bodyweight','Bodyweight','Band / elastic','Other']){
    assert.equal(canAddLoad(profile),false);
    const m=samples()[1];m.profile=profile;
    m.goals[goalKey(m)]=readGoal(8,10,2.5);
    assert.equal(nextTarget(m).kind,'repeat');
  }
});
test('Fill target kg preserves entered fields, zero load and skipped sides',()=>{
  const draft=emptyRows(true);
  Object.assign(draft[0],{kg:'0',reps:'11',rpe:'9.5',rir:0});
  const plan={uni:true,rows:[{id:'L1',kg:20,reps:12},{id:'R2',kg:0,reps:12}]};
  const updated=targetWeights(draft,plan);
  assert.equal(updated.filled,1);
  assert.equal(draft.length,2);
  assert.deepEqual(updated.rows[0],draft[0]);
  assert.deepEqual(updated.rows[1],emptyRows(true)[1]);
  assert.deepEqual(updated.rows[2],emptyRows(true,2)[0]);
  assert.deepEqual(updated.rows[3],{id:'R2',kg:0,reps:'',rpe:'',rir:''});
  assert.equal(targetWeights(updated.rows,plan).filled,0);
});
test('Saved targets are independent of later goal edits and rescore after corrections',()=>{
  const m=samples()[1],plan=nextTarget(m);
  const s={plate:plan.plate,target:plan,rows:[{id:'2',kg:47.5,reps:9},{id:'1',kg:45,reps:10}]};
  m.goals[goalKey(m)].step=5;
  assert.equal(nextTarget(m).rows[0].kg,50);
  assert.deepEqual(targetScore(s),{met:1,total:2,missed:[plan.rows[0]]});
  s.rows[1].kg=47.5;
  assert.deepEqual(targetScore(s),{met:2,total:2,missed:[]});
  s.rows.pop();
  assert.deepEqual(targetScore(s),{met:1,total:2,missed:[plan.rows[0]]});
  s.plate='Bumper';
  assert.equal(targetScore(s),null);
  assert.equal(targetScore({rows:[]}),null);
});

test('A missed unilateral target shows the exact side and saved values in history',async()=>{
  const {resultText}=await import('./target-view.mjs');
  const m=samples()[0],target=nextTarget(m);
  const session={uni:true,target,rows:structuredClone(target.rows)};
  session.rows.at(-1).reps--;
  assert.equal(resultText(session),'3 of 4 set targets reached');
  assert.equal(resultText(session,true),'3 of 4 set targets reached\nUnmet target · R2 · 30 kg × 12');
  session.rows.at(-1).reps++;
  assert.equal(resultText(session,true),'4 of 4 set targets reached');
});

function recordMachine(...entries){
  const uni=/^[LR]/.test(entries[0][0][0]);
  return {profile:'Pin-loaded',plate:'',uni,sessions:entries.map((sets,i)=>({
    id:'s'+i,uni,rows:sets.map(([id,kg,reps])=>({id,kg,reps}))
  })).reverse()};
}
test('First sessions establish a baseline, same-weight ties keep their first source',()=>{
  const m=recordMachine([['1',20,8],['2',20,10]],[['1',20,10]]);
  const before=structuredClone(m);
  const {tracks,bySession}=machineRecords(m);
  assert.equal(tracks[0].top.best.id,'2');
  assert.equal(tracks[0].top.session.id,'s0');
  assert.equal(bySession.get(m.sessions[1]).milestone,1);
  for(const s of m.sessions)assert.deepEqual(bySession.get(s).events,[]);
  assert.deepEqual(m,before);
});
test('Records compare each side independently, with no baseline for an absent side',()=>{
  const m=recordMachine([['R1',20,8]]);
  assert.equal(machineRecords(m).tracks[0].top,undefined);
  m.sessions.unshift({id:'next',uni:true,rows:[{id:'L1',kg:25,reps:6},{id:'R1',kg:20,reps:10}]});
  const {tracks,bySession}=machineRecords(m);
  assert.equal(tracks[0].first.kg,25);
  assert.equal(tracks[1].top.best.reps,10);
  assert.deepEqual(bySession.get(m.sessions[0]).events.map(e=>[e.side,e.kind]),[['R','reps']]);
});
test('A session earns one rep record per existing load and one peak per side',()=>{
  const m=recordMachine([['1',10,20],['2',25,8]],[['1',25,9],['2',25,11],['3',27.5,5],['4',30,4]]);
  const {tracks,bySession}=machineRecords(m);
  assert.deepEqual(bySession.get(m.sessions[0]).events.map(e=>[e.kind,e.previous.kg,e.row.id]),
    [['reps',25,'2'],['load',25,'4']]);
  assert.equal(tracks[0].top.best.kg,30);
  assert.equal(tracks[0].weights.get(25).first.reps,8);
  assert.equal(tracks[0].weights.get(25).best.reps,11);
});
test('Weight and rep gains have different baselines, and zero is never a denominator',()=>{
  const m=samples()[0],{tracks}=machineRecords(m);
  assert.equal(improvement(tracks[0].first.kg,tracks[0].top.best.kg,'kg'),'20%');
  assert.equal(improvement(tracks[0].top.first.reps,tracks[0].top.best.reps,'reps'),'10%');
  assert.equal(improvement(tracks[1].top.first.reps,tracks[1].top.best.reps,'reps'),'9.1%');
  assert.equal(improvement(0,2.5,'kg'),'2.5 kg');
  assert.equal(improvement(0,0,'kg'),'');
  assert.equal(improvement(100,100.01,'kg'),'<0.1%');
});
test('Zero-load sets can earn rep records before the first loaded set',()=>{
  const m=recordMachine([['1',0,8]],[['1',0,9]],[['1',2.5,8]]);
  const {tracks,bySession}=machineRecords(m);
  assert.equal(tracks[0].first.kg,0);
  assert.equal(bySession.get(m.sessions[1]).events[0].kind,'reps');
  assert.equal(bySession.get(m.sessions[0]).events[0].kind,'load');
});
test('Assisted bodyweight tracks the least assistance including zero in records and charts',()=>{
  const m=recordMachine([['1',20,8]],[['1',25,12]],[['1',15,5],['2',0,2]]);
  m.profile='Assisted bodyweight';
  const {tracks,bySession}=machineRecords(m);
  assert.equal(tracks[0].top.best.kg,0);
  assert.equal(bySession.get(m.sessions[1]).events.length,0);
  assert.equal(bySession.get(m.sessions[0]).events[0].kind,'assistance');
  assert.equal(improvement(20,0,'kg'),'100%');
  assert.deepEqual(chartValues(m.sessions[0],'load',m.profile),[0]);
  assert.deepEqual(chartValues(m.sessions[0],'reps',m.profile),[7]);
});
test('Matching history, charts and goals use the same mode, plate and profile',()=>{
  const m=prepareMachine(samples()[1]);
  m.sessions[0].plate='Bumper';
  m.sessions[1].profile='Plate-loaded cable';
  m.sessions[2].uni=true;m.sessions[2].rows=[{id:'L1',kg:100,reps:3}];
  const result=machineRecords(m);
  assert.deepEqual(result.sessions,m.sessions.slice(3));
  assert.equal(result.sessions[0],matchingSession(m));
  assert.equal(result.tracks[0].top.best.kg,40);
  assert.equal(result.bySession.get(m.sessions[0]).milestone,1);
  m.draftPlates.false='Bumper';
  assert.deepEqual(machineRecords(m).sessions,[m.sessions[0]]);
  m.draftPlates.false='Mixed';
  assert.deepEqual(machineRecords(m).sessions,[]);
  assert.equal(machineRecords(m).bySession.size,5);
});
test('Correcting an older entry or removing a later session recomputes awards and source indices',()=>{
  const m=recordMachine([['1',20,9]],[['1',25,10]],[['1',25,11]]);
  assert.equal(machineRecords(m).bySession.get(m.sessions[0]).events[0].kind,'reps');
  m.sessions[1].rows[0].reps=12;
  let a=machineRecords(m);
  assert.equal(a.bySession.get(m.sessions[0]).events.length,0);
  assert.equal(a.tracks[0].top.session,m.sessions[1]);
  m.sessions.splice(1,1);
  a=machineRecords(m);
  assert.equal(a.bySession.get(m.sessions[0]).events[0].kind,'load');
  assert.equal(a.bySession.get(a.tracks[0].top.session).index,0);
});
test('Session milestones count matching visits once, regardless of rows or elapsed dates',()=>{
  const m=recordMachine(...Array.from({length:101},()=>[['L1',20,8],['R1',20,8]]));
  const result=machineRecords(m);
  assert.deepEqual([...result.bySession.values()].map(x=>x.milestone).filter(Boolean),[1,5,10,25,50,100]);
  assert.equal(result.sessions.length,101);
  assert.equal(result.sessions[0].id,'s100');
  assert.equal(result.tracks[1].top.session.id,'s0');
});

test('Browsing another plate history leaves the draft, previous session and next target untouched',()=>{
  const m=prepareMachine(samples()[1]);
  m.sessions[1].plate='Bumper';
  m.sessions[1].rows[0].kg=65;
  m.sessions[2].profile='Plate-loaded cable';m.sessions[2].plate='Mixed';
  m.sessions[3].uni=true;m.sessions[3].plate='Calibrated steel';
  const before=structuredClone(m);
  const target=nextTarget(m);
  const other=machineRecords(m,'Bumper');
  assert.deepEqual(other.choices,[m.plate,'Bumper']);
  assert.equal(other.plate,'Bumper');
  assert.equal(other.tracks[0].top.best.kg,65);
  assert.equal(other.bySession.get(other.tracks[0].top.session).index,1);
  assert.equal(matchingSession(m),m.sessions[0]);
  assert.deepEqual(nextTarget(m),target);
  assert.deepEqual(m,before);
  assert.equal(machineRecords(m,'Mixed').plate,m.plate);
  m.sessions.splice(1,1);
  assert.equal(machineRecords(m,'Bumper').plate,m.plate);
});
test('Saving a plate override can keep that history visible after the logging default returns',()=>{
  const m=prepareMachine(samples()[1]);
  m.draftPlates.false='Bumper';
  assert.equal(machineRecords(m).sessions.length,0);
  const s=makeSession(m,[{id:'1',kg:'55',reps:'8'}],'extra','today');
  m.sessions.unshift(s);
  delete m.draftPlates.false;
  assert.equal(machineRecords(m).plate,'Rubber-coated');
  assert.deepEqual(machineRecords(m,s.plate).sessions,[s]);
  assert.equal(machineRecords(m,s.plate).bySession.get(s).milestone,1);
  assert.equal(matchingSession(m),m.sessions[1]);
});

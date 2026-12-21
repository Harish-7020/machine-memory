import test from 'node:test';
import assert from 'node:assert/strict';
import {samples} from './core.mjs';
import {calendarDay,gymDashboard,idleMachines,periods,trendValues} from './dashboard.mjs';

// This week spans the spring daylight saving change in New York.
const now=new Date(2026,2,12,17);
function date(ago,hour=12){
  const d=new Date(now);
  d.setDate(d.getDate()-ago);
  d.setHours(hour,0,0,0);
  return d.toISOString();
}
const row=(id,kg,reps=8)=>({id,kg,reps});
const log=(ago,kg=25,extra={})=>({date:date(ago),uni:false,plate:'',rows:[row('1',kg)],...extra});
const single=(ago,...rows)=>log(ago,0,{uni:true,rows});
const machine=(id,sessions=[],gym='Home')=>({id,gym,name:'Press',profile:'Pin-loaded',uni:false,sessions});
const report=(list,days)=>gymDashboard(list,'Home',days,now);
const empty={days:0,logs:0,records:0};

test('each comparison uses adjacent, equally long local calendar periods',()=>{
  for(const n of periods){
    const ages=[0,n-1,n,2*n-1,2*n];
    const data=report([machine('a',ages.map((age,i)=>log(age,25,{date:date(age,i%2?0:16)})))],n);
    assert.equal(data.start,calendarDay(date(n-1,0)));
    assert.equal(data.end,calendarDay(now));
    assert.deepEqual(data.summary,{days:2,logs:2,records:0});
    assert.deepEqual(data.previous,data.summary);
    assert.equal(data.used[0].age,0);
  }
  assert.throws(()=>report([],8),/period/);
});

test('a day counts once across machines, each save counts once and gyms stay separate',()=>{
  const list=[machine('a',[log(2),log(2)]),machine('b',[log(2),log(3)]),machine('c',[log(1)],'Away')];
  const data=report(list);
  assert.deepEqual(data.summary,{days:2,logs:4,records:0});
  assert.equal(data.inventory.length,2);
  assert.deepEqual(gymDashboard(list,'Away',7,now).summary,{days:1,logs:1,records:0});
});

test('rank usage by count then recency without reordering source sessions or changing drafts',()=>{
  const list=[machine('a',[log(5),log(3)]),machine('b',[log(0)]),machine('c',[log(2),log(4)])];
  list[0].drafts={false:[row('1',200)]};
  const before=structuredClone(list);
  const data=report(list);
  assert.deepEqual(data.used.map(x=>[x.machine.id,x.logs]),[['c',2],['a',2],['b',1]]);
  assert.deepEqual(data.trends.map(t=>t.machine.id),['c','a']);
  assert.deepEqual(list,before);
});

test('record baselines include older sessions outside both periods',()=>{
  const m=machine('a',[log(3,30),log(110,40),log(8,35),log(2,40),log(0,42.5)]);
  const data=report([m],7);
  assert.equal(data.previous.records,0);
  assert.equal(data.summary.records,1);
  assert.equal(data.recent[0].events[0].previous.kg,40);
  assert.strictEqual(data.recent[0].session,m.sessions[4]);
});

test('two side records share one session link and recent entries stay newest first',()=>{
  const m=machine('a',[single(0,row('R1',26)),single(2,row('L1',22),row('R1',25,9)),
    single(3,row('L1',20),row('R1',25))]);
  const data=report([m]);
  assert.equal(data.summary.records,3);
  assert.equal(data.recent.length,2);
  assert.strictEqual(data.recent[0].session,m.sessions[0]);
  assert.strictEqual(data.recent[1].machine,m);
  assert.deepEqual(data.recent[1].events.map(e=>[e.side,e.kind]),[['L','load'],['R','reps']]);
});

test('corrections and deletions rebuild the record timeline and trend eligibility',()=>{
  const m=machine('a',[log(0,30),log(1,25),log(2,20)]);
  assert.equal(report([m]).summary.records,2);
  m.sessions[1].rows[0].kg=35;
  assert.deepEqual(report([m]).recent.map(e=>e.session.date),[date(1)]);
  m.sessions.splice(1,1);
  assert.equal(report([m]).recent[0].events[0].previous.kg,20);
  m.sessions.pop();
  const data=report([m]);
  assert.equal(data.summary.records,0);
  assert.deepEqual(data.trends,[]);
});

test('idle filter includes the threshold and never-used machines, independent of chart range',()=>{
  const list=[machine('new'),...[13,14,30,120,0].map(n=>machine(String(n),[log(n)]))];
  for(const period of periods){
    const {inventory}=report(list,period);
    assert.deepEqual(idleMachines(inventory).map(i=>i.age),[null,120,30,14]);
    assert.deepEqual(idleMachines(inventory,30).map(i=>i.age),[null,120,30]);
    assert.deepEqual(idleMachines(inventory,7).map(i=>i.age),[null,120,30,14,13]);
  }
});

test('malformed and future timestamps do not contribute to usage, records or last use',()=>{
  const m=machine('a',['invalid',null,'',date(-1),date(0,18)].map(date=>log(0,90,{date})));
  const data=report([m]);
  assert.deepEqual(data.summary,empty);
  assert.deepEqual(data.previous,empty);
  assert.equal(data.inventory[0].age,null);
  assert.deepEqual(data.used,[]);
  assert.deepEqual(report([]).inventory,[]);
});

test('only matching machine, mode, profile and plate histories form a series',()=>{
  const plate=(ago,type,extra={})=>log(ago,20,{profile:'Plate-loaded',plate:type,...extra});
  const m=machine('a',[plate(0,'Bumper'),plate(2,'Metal / cast iron'),plate(3,'Bumper',{profile:'Plate-loaded cable'}),
    plate(4,'Bumper',{uni:true,rows:[row('L1',20)]}),plate(6,'Bumper'),plate(7,'Metal / cast iron')]);
  const other=machine('b',[plate(1,'Bumper')]);
  const data=report([m,other],7);
  assert.equal(data.trends.length,1);
  assert.deepEqual(data.trends[0].sessions,[m.sessions[4],m.sessions[0]]);
  assert.equal(data.trends[0].profile,'Plate-loaded');
  assert.equal(data.trends[0].plate,'Bumper');
  assert.equal(report([m,other],28).trends.length,2);
});

test('unilateral trends keep zero load, skipped sides and a single observation distinct',()=>{
  const m=machine('a',[single(0,row('L1',0.3)),single(1,row('R1',15)),single(2,row('L1',0))]);
  const [trend]=report([m]).trends;
  const result=trendValues(trend,'load');
  assert.deepEqual(result.points.map(p=>p.values),[[0,null],[null,15],[0.3,null]]);
  assert.deepEqual(result.sides,[{side:'L',first:0,last:0.3,change:0.3},{side:'R',first:15,last:15,change:null}]);
  assert.strictEqual(result.points[0].session,m.sessions[2]);
});

test('total reps sum all logged rows on each side and never invent skipped values',()=>{
  const m=machine('a',[single(0,row('L1',12,8),row('L2',10,5)),single(3,row('L1',10,10))]);
  const result=trendValues(report([m]).trends[0],'reps');
  assert.deepEqual(result.points.map(p=>p.values),[[10,null],[13,null]]);
  assert.equal(result.sides[0].change,3);
  assert.equal(result.sides[1].change,null);
  assert.equal(result.sides[1].last,undefined);
});

test('assisted setups track minimum assistance and preserve the direction of rep changes',()=>{
  const m=machine('a',[log(0,0,{rows:[row('1',25),row('2',12.5)]}),log(4,20)]);
  m.profile='Assisted bodyweight';
  const data=report([m]);
  const load=trendValues(data.trends[0],'load'),reps=trendValues(data.trends[0],'reps');
  assert.equal(load.assisted,true);
  assert.equal(load.sides[0].change,-7.5);
  assert.equal(reps.assisted,false);
  assert.equal(reps.sides[0].change,8);
  assert.equal(data.recent[0].events[0].kind,'assistance');
});

test('the sample dashboard has a reproducible four-week comparison and grouped records',()=>{
  const list=samples(now);
  const data=gymDashboard(list,'Riverside',undefined,now);
  assert.equal(data.days,28);
  assert.deepEqual(data.summary,{days:10,logs:11,records:13});
  assert.deepEqual(data.previous,{days:4,logs:4,records:2});
  assert.deepEqual(data.used.map(i=>i.logs),[5,4,2]);
  assert.equal(data.recent.length,8);
  assert.deepEqual(gymDashboard(list,'Downtown',7,now).trends,[]);
});

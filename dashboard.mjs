import {historyKey,machineRecords,chartValues} from './core.mjs';

export const periods=[7,28,84];
const dayMs=86400000;

// Map local calendar dates to consecutive integers, including across DST changes.
export function calendarDay(value){
  const date=new Date(value);
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/dayMs;
}
export function dayLabel(day){
  return new Date(day*dayMs).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
}

function totals(entries){
  return {days:new Set(entries.map(e=>e.day)).size,logs:entries.length,
    records:entries.reduce((n,e)=>n+e.events.length,0)};
}

export function gymDashboard(list,gym,days=28,now=new Date()){
  if(!periods.includes(days))throw Error('Invalid dashboard period');
  const end=calendarDay(now),start=end-days+1;
  const inventory=[],current=[],previous=[];
  for(const machine of list){
    if(machine.gym!==gym)continue;
    const valid=machine.sessions.filter(s=>s.date&&Number.isFinite(Date.parse(s.date))&&Date.parse(s.date)<=now.getTime())
      .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
    // Include all earlier history when deciding which entries actually set a record.
    const {bySession}=machineRecords({...machine,sessions:valid});
    const last=valid[0],lastTime=last?Date.parse(last.date):null;
    const item={machine,lastTime,age:last?end-calendarDay(lastTime):null,logs:0};
    inventory.push(item);
    for(const session of valid){
      const day=calendarDay(session.date);
      if(day<start-days)break;
      const entry={machine,session,day,events:bySession.get(session).events};
      if(day<start)previous.push(entry);
      else{current.push(entry);item.logs++}
    }
  }
  current.sort((a,b)=>Date.parse(b.session.date)-Date.parse(a.session.date));
  const used=inventory.filter(i=>i.logs).sort((a,b)=>b.logs-a.logs||b.lastTime-a.lastTime);
  const series=new Map();
  for(const entry of current){
    const {machine,session}=entry;
    const key=JSON.stringify([machine.id,historyKey(machine,session)]);
    if(!series.has(key))series.set(key,{key,machine,uni:session.uni,plate:session.plate,
      profile:session.profile??machine.profile,sessions:[]});
    series.get(key).sessions.push(session);
  }
  // Keep the most recently used comparable setups first and chart them oldest first.
  const trends=[...series.values()].filter(t=>t.sessions.length>=2);
  for(const trend of trends)trend.sessions.reverse();
  return {gym,start,end,days,inventory,used,trends,summary:totals(current),previous:totals(previous),
    recent:current.filter(e=>e.events.length)};
}

export function idleMachines(inventory,threshold=14){
  return inventory.filter(item=>item.age===null||item.age>=threshold)
    .sort((a,b)=>(b.age??Infinity)-(a.age??Infinity)||a.machine.name.localeCompare(b.machine.name));
}

export function trendValues(trend,metric){
  const points=trend.sessions.map(session=>({session,values:chartValues(session,metric,trend.profile)}));
  const sides=(trend.uni?['L','R']:['']).map((side,i)=>{
    const values=points.map(p=>p.values[i]).filter(Number.isFinite);
    const first=values[0],last=values.at(-1);
    const change=values.length>1?Number((last-first).toFixed(6)):null;
    return {side,first,last,change};
  });
  return {points,sides,assisted:trend.profile==='Assisted bodyweight'&&metric==='load'};
}

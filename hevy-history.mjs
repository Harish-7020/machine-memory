import {calendarDay,periods} from './dashboard.mjs';

const valid=n=>Number.isFinite(n)&&n>=0;
const volumeOf=set=>valid(set.kg)&&valid(set.reps)?set.kg*set.reps:0;
const idOf=exercise=>exercise.template?'id:'+exercise.template:'title:'+exercise.title.trim().toLowerCase();

// The account history is an in-memory view. Workouts are never local machine sessions.
export function workoutStats(workout){
  let sets=0,volume=0,reps=0;
  for(const exercise of workout.exercises){
    for(const set of exercise.sets){
      sets++;
      volume+=volumeOf(set);
      if(valid(set.reps))reps+=set.reps;
    }
  }
  return {sets,volume,reps};
}

function totals(workouts){
  const dates=new Set();
  let sets=0,volume=0;
  for(const workout of workouts){
    const stats=workoutStats(workout);
    dates.add(calendarDay(workout.date));
    sets+=stats.sets;
    volume+=stats.volume;
  }
  return {days:dates.size,workouts:workouts.length,sets,volume};
}

export function historyDashboard(workouts,{days=28,now=new Date(),groups=new Map(),gym=''}={}){
  if(days!==0&&!periods.includes(days))throw Error('Invalid history period');
  const end=calendarDay(now),current=[],previous=[],seen=new Set();
  let start=days?end-days+1:end;
  for(const workout of workouts){
    const time=Date.parse(workout.date);
    if(!workout.id||seen.has(workout.id)||!Number.isFinite(time)||time>now.getTime())continue;
    seen.add(workout.id);
    if(gym&&groups.get(workout.id)!==gym)continue;
    const day=calendarDay(time);
    if(!days)start=Math.min(day,start);
    if(day>=start)current.push(workout);
    else if(day>=start-days)previous.push(workout);
  }
  current.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const span=days?days===7?1:7:Math.max(1,Math.ceil((end-start+1)/12));
  const buckets=Array.from({length:Math.ceil((end-start+1)/span)},(_,i)=>({
    first:start+i*span,last:Math.min(end,start+(i+1)*span-1),workouts:0,sets:0,volume:0
  }));
  const byExercise=new Map();
  for(const workout of current){
    const day=calendarDay(workout.date),bucket=buckets[Math.floor((day-start)/span)];
    const stats=workoutStats(workout);
    bucket.workouts++;bucket.sets+=stats.sets;bucket.volume+=stats.volume;
    for(const exercise of workout.exercises){
      const key=idOf(exercise);
      if(!byExercise.has(key))byExercise.set(key,{key,title:exercise.title,visits:[],sets:0});
      const group=byExercise.get(key);
      if(group.visits.at(-1)?.workout!==workout)group.visits.push({workout,sets:[]});
      group.visits.at(-1).sets.push(...exercise.sets);
      group.sets+=exercise.sets.length;
    }
  }
  const exercises=[...byExercise.values()].sort((a,b)=>b.visits.length-a.visits.length||b.sets-a.sets||a.title.localeCompare(b.title));
  return {start,end,current,buckets,exercises,summary:totals(current),previous:days?totals(previous):null};
}

// A page may overlap the next one after a change in ordering on Hevy.
export function mergePage(history,data,page){
  if(!Number.isSafeInteger(page)||page<1||page!==(history?.page??0)+1||
    !Array.isArray(data?.workouts)||!Number.isSafeInteger(data.pages)||data.pages<1)throw Error('Unexpected Hevy page.');
  const unique=new Map((history?.workouts??[]).map(w=>[w.id,w]));
  let skipped=history?.skipped??0;
  for(const w of data.workouts){
    if(!w?.id||!Number.isFinite(Date.parse(w.date))||!Array.isArray(w.exercises)){
      skipped++;
      continue;
    }
    if(!unique.has(w.id))unique.set(w.id,w);
  }
  const workouts=[...unique.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  return {page,pages:Math.max(page,data.pages),workouts,skipped};
}

// Bound each request batch. Never assume a page covers a full training period.
export async function readHistory({read,history=null,signal,limit=5,onPage=()=>{}}){
  let next=history;
  for(let n=0;n<limit&&(!next||next.page<next.pages);n++){
    signal.throwIfAborted();
    const page=(next?.page??0)+1;
    const data=await read(page,signal);
    signal.throwIfAborted();
    next=mergePage(next,data,page);
    onPage(next);
  }
  return next;
}

export const profiles=['Pin-loaded','Plate-loaded','Cable stack','Plate-loaded cable','Barbell / plates','Dumbbell','Bodyweight','Assisted bodyweight','Band / elastic','Hydraulic','Pneumatic','Digital / magnetic','Other'];
export const brands=['Unspecified','Arsenal Strength','Atlantis','Cybex','Eleiko','Gym80','Hammer Strength','Hoist','Impulse','Life Fitness','Matrix','Nautilus','Panatta','Precor','Prime Fitness','Rogue','Sorinex','Technogym','Torque','Watson','Other'];
export const plates=['Rubber-coated','Metal / cast iron','Bumper','Calibrated steel','Urethane-coated','Change plates','Mixed','Other'];
export const hasPlates=p=>['Plate-loaded','Plate-loaded cable','Barbell / plates'].includes(p);
export function emptyRows(uni,n=1){
  return (uni?['L','R']:['']).map(side=>({id:side+n,kg:'',reps:'',rpe:'',rir:''}));
}
export function validate(rows){
  const result=[];
  for(const row of rows){
    const r={id:row.id};
    for(const k of ['kg','reps','rpe','rir'])r[k]=row[k]===''||row[k]==null?null:Number(row[k]);
    if([r.kg,r.reps,r.rpe,r.rir].every(x=>x===null))continue;
    const error=msg=>{throw Error(row.id+' · '+msg)};
    if(!Number.isFinite(r.kg)||r.kg<0)error('Enter kg, including 0 for no added load.');
    if(!Number.isInteger(r.reps)||r.reps<1)error('Enter a positive whole number of reps.');
    if(r.rpe!==null&&(r.rpe<6||r.rpe>10||!Number.isInteger(r.rpe*2)))error('RPE must be 6–10 in half steps.');
    if(r.rir!==null&&(!Number.isInteger(r.rir)||r.rir<0))error('RIR must be a whole number of 0 or more.');
    result.push(r);
  }
  if(!result.length)throw Error('Fill in at least one set.');
  return result;
}
export function record(sessions,side){
  const sets=sessions.flatMap(x=>x.rows).filter(x=>side?x.id.startsWith(side):!/[LR]/.test(x.id));
  return sets.sort((a,b)=>b.kg-a.kg||b.reps-a.reps)[0];
}
export function samples(){
  return [
    ['Riverside','Leg extension','01','Hoist',0,30,true,'4','2','3'],
    ['Riverside','Chest press','02','Impulse',1,45,false,'3','1',''],
    ['Riverside','Leg extension','03','Nautilus',0,25,true,'5','3','2'],
    ['Downtown','Lat pulldown','01','Hammer Strength',3,40,true,'2','','4']
  ].map(([gym,name,station,brand,p,weight,uni,seat,back,pad],i)=>({
    id:'example'+i,gym,name,station,brand,profile:profiles[p],plate:hasPlates(profiles[p])?plates[i-1]:'',seat,back,pad,note:'',uni,
    goals:i===0?{'Pin-loaded|single':{min:8,max:12,step:5}}:
      i===1?{'Plate-loaded|both':{min:8,max:10,step:2.5}}:{},
    sessions:[1,5,10,14,19].map((d,j)=>({id:'example'+i+'-'+j,uni,date:new Date(Date.now()-d*86400000).toISOString(),plate:hasPlates(profiles[p])?plates[i-1]:'',
      rows:[1,2].flatMap(n=>emptyRows(uni,n).map((r,k)=>({...r,kg:weight-[0,0,2.5,5,5][j],reps:12-n+k-(j%2),rpe:8+n/2,rir:null}))) }))
  }));
}

// Workout data is displayed for this visit only. No side or effort conversion is inferred.
export function normalizeLabel(value){
  return String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').trim().toLowerCase()
    .replace(/[\s\p{Pd}()]+/gu,' ').trim();
}
export function filterWorkouts(workouts,query){
  const words=normalizeLabel(query).split(' ').filter(Boolean);
  if(!words.length)return workouts;
  return workouts.map(w=>({...w,exercises:w.exercises.filter(e=>{
    const text=normalizeLabel([w.title,e.title].join(' '));
    return words.every(word=>text.includes(word));
  })})).filter(w=>w.exercises.length);
}
function timeLabel(seconds){
  if(!Number.isFinite(seconds)||seconds<0)return '';
  let n=Math.round(seconds);
  const h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
  if(!h&&!m)return seconds+' s';
  return [h?h+' h':'',m?m+' min':'',s?s+' s':''].filter(Boolean).join(' ');
}
export function describeSet(set){
  const kind={warmup:'Warm-up',dropset:'Drop set',failure:'Failure'}[set.type];
  const fields=[Number.isFinite(set.kg)?set.kg+' kg':'',
    Number.isFinite(set.reps)?set.reps+' reps':'',
    Number.isFinite(set.meters)?set.meters+' m':'',timeLabel(set.seconds),Number.isFinite(set.rpe)?'RPE '+set.rpe:''].filter(Boolean);
  if(!fields.length)return '';
  return (typeof kind==='string'?kind+' · ':'')+fields.join(' · ');
}

// Fill only missing load and rep fields on the opposite side of the same pair.
export function copyAcross(rows,from){
  const source=new Map(rows.filter(r=>r.id[0]===from).map(r=>[r.id.slice(1),r]));
  const target=from==='L'?'R':'L';
  let filled=0;
  for(const r of rows){
    if(r.id[0]!==target)continue;
    const other=source.get(r.id.slice(1));
    if(!other)continue;
    for(const field of ['kg','reps']){
      if((r[field]===''||r[field]==null)&&other[field]!==''&&other[field]!=null){
        r[field]=other[field];
        filled++;
      }
    }
  }
  return filled;
}

// Reuse only weight and reps. Effort is specific to today's set.
export function repeatRows(rows, previous){
  const step=previous.uni?2:1;
  const result=rows.map(r=>({...r}));
  const byId=new Map(previous.rows.map(r=>[r.id,r]));
  const count=Math.max(...previous.rows.map(r=>Number(r.id.replace(/^[LR]/,''))),0);
  for(let n=result.length/step+1;n<=count;n++)result.push(...emptyRows(previous.uni,n));
  for(const row of result){
    const last=byId.get(row.id);
    if(!last)continue;
    for(const key of ['kg','reps'])if(row[key]===''||row[key]==null)row[key]=last[key];
  }
  return result;
}

export function findMachines(list,query){
  const words=normalizeLabel(query).split(' ');
  return pinnedFirst(list).filter(m=>{
    const label=normalizeLabel([m.gym,m.name,m.station,m.brand,m.profile].join(' '));
    return words.every(word=>label.includes(word));
  });
}

export function chartValues(session,metric){
  return (session.uni?['L','R']:['']).map(side=>{
    const rows=session.rows.filter(row=>!side||row.id.startsWith(side));
    if(!rows.length)return null;
    if(metric==='reps')return rows.reduce((sum,r)=>sum+r.reps,0);
    return Math.max(...rows.map(r=>r.kg));
  });
}

// Keep the saved list in creation order so unpinning restores the original order.
export function pinnedFirst(list){
  return [...list.filter(m=>m.pinned),...list.filter(m=>!m.pinned)];
}

// Older profiles stored a single current mode and optional plate override.
export function prepareMachine(m){
  m.defaultUni??=m.uni;
  m.draftNotes??={};
  m.draftPlates??={};
  if(m.today){
    m.draftPlates[m.uni]??=m.today;
    delete m.today;
  }
  return m;
}

export function switchMode(m,uni){
  prepareMachine(m);
  m.uni=uni;
}

export function activateMachine(m){
  prepareMachine(m);
  const pending=m.drafts?.[m.uni]?.some(r=>['kg','reps','rpe','rir'].some(k=>r[k]!=null&&r[k]!==''));
  if(!pending&&!m.draftNotes[m.uni]&&!m.draftPlates[m.uni])m.uni=m.defaultUni;
}

export function makeSession(m,rows,id,date){
  prepareMachine(m);
  return {id,date,uni:m.uni,rows:validate(rows),plate:m.draftPlates[m.uni]||m.plate,
    memo:(m.draftNotes[m.uni]||'').trim(),note:m.note};
}

// Compare only left/right rows with the same ordinal and weight.
export function matchedReps(session){
  if(!session?.uni)return null;
  const pairs=new Map();
  for(const r of session.rows){
    const n=r.id.slice(1);
    if(!pairs.has(n))pairs.set(n,{});
    pairs.get(n)[r.id[0]]=r;
  }
  const totals={left:0,right:0,matched:0,skipped:0};
  for(const {L,R} of pairs.values()){
    if(!L||!R||L.kg!==R.kg){totals.skipped++;continue}
    totals.left+=L.reps;totals.right+=R.reps;totals.matched++;
  }
  return totals;
}

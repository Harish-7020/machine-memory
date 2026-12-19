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
    sessions:[1,5,10,14,19].map((d,j)=>({id:'example'+i+'-'+j,uni,date:new Date(Date.now()-d*86400000).toISOString(),plate:hasPlates(profiles[p])?plates[i-1]:'',
      rows:[1,2].flatMap(n=>emptyRows(uni,n).map((r,k)=>({...r,kg:weight-[0,0,2.5,5,5][j],reps:12-n+k-(j%2),rpe:8+n/2,rir:null}))) }))
  }));
}

// Workout data is displayed for this visit only. No side or effort conversion is inferred.
export function filterWorkouts(workouts,query){
  const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  const words=norm(query).split(/\s+/).filter(Boolean);
  if(!words.length)return workouts;
  return workouts.map(w=>({...w,exercises:w.exercises.filter(e=>{
    const text=norm([w.title,e.title].join(' '));
    return words.every(word=>text.includes(word));
  })})).filter(w=>w.exercises.length);
}
export function describeSet(set){
  const kind={warmup:'Warm-up',dropset:'Drop set',failure:'Failure'}[set.type];
  const fields=[Number.isFinite(set.kg)?set.kg+' kg':'',
    Number.isFinite(set.reps)?set.reps+' reps':'',Number.isFinite(set.rpe)?'RPE '+set.rpe:''].filter(Boolean);
  if(!fields.length)return '';
  return (typeof kind==='string'?kind+' · ':'')+fields.join(' · ');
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
  const words=query.toLowerCase().trim().split(/\s+/);
  return list.filter(m=>{
    const label=[m.gym,m.name,m.station,m.brand,m.profile].join(' ').toLowerCase();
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

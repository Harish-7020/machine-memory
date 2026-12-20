import {emptyRows} from './core.mjs';

// Goals live on a machine. Each mode and resistance profile has its own settings.
export const goalKey=m=>m.profile+'|'+(m.uni?'single':'both');
export const canAddLoad=profile=>[
  'Pin-loaded','Cable stack','Plate-loaded','Plate-loaded cable','Barbell / plates','Dumbbell'
].includes(profile);

export function readGoal(minimum,maximum,increment){
  const min=Number(minimum),max=Number(maximum),step=Number(increment||0);
  if(![min,max].every(n=>Number.isSafeInteger(n)&&n>0))
    throw Error('Use positive whole numbers for both rep limits.');
  if(max<min)throw Error('The top of the range must be at least the starting reps.');
  if(!Number.isFinite(step)||step<0||step!==Number(step.toFixed(3)))
    throw Error('Use a positive kg increment with up to three decimals, or leave it blank.');
  return {min,max,step};
}

export function matchingSession(m){
  const plate=m.draftPlates?.[m.uni]||m.plate||'';
  // Sessions recorded before profiles were saved inherit the original machine profile.
  return m.sessions.find(s=>s.uni===m.uni&&(s.profile??m.profile)===m.profile&&(s.plate||'')===plate);
}

export function nextTarget(m){
  const goal=m.goals?.[goalKey(m)],previous=matchingSession(m);
  if(!goal||!previous?.rows.length)return null;
  const {min,max,step}=goal;
  const rows=previous.rows.map(({id,kg,reps})=>({id,kg,reps}));
  const plan=(kind,reason)=>({kind,reason,rows,plate:previous.plate||'',uni:m.uni});
  // Neither scale is translated. A maximum recorded on either one takes priority.
  const effort=previous.rows.find(r=>r.rpe===10||r.rir===0);
  if(effort)return plan('repeat',(m.uni?effort.id:'Set '+effort.id)+' was logged at '+(effort.rir===0?'0 RIR':'RPE 10')+'. Repeat the recorded weights and reps.');

  // Increase at most one row per side. Equal rep counts use the first set.
  let changed=0;
  for(const side of m.uni?['L','R']:['']){
    const candidates=rows.filter(r=>r.id.startsWith(side)&&r.reps<max);
    if(!candidates.length)continue;
    const row=candidates.reduce((a,b)=>a.reps<=b.reps?a:b);
    row.reps++;
    changed++;
  }
  if(changed)return plan('reps',changed===2?
    'Add one rep to the lowest-rep set on each side.':'Add one rep to the lowest-rep set below your limit.');
  if(!step||!canAddLoad(m.profile))return plan('repeat','Top of the range reached. No weight increase is configured.');
  if(m.uni){
    const ids=new Set(rows.map(r=>r.id));
    if(rows.some(r=>!ids.has((r.id[0]==='L'?'R':'L')+r.id.slice(1))))
      return plan('repeat','A side was skipped. A weight increase needs complete pairs.');
  }
  if(rows.some(r=>r.kg!==rows[0].kg))
    return plan('repeat','Weights varied. A weight increase needs one load across all sets.');
  const kg=Number((rows[0].kg+step).toFixed(6));
  if(!Number.isFinite(kg)||kg<=rows[0].kg)return plan('repeat','Check the weight increment.');
  for(const row of rows){row.kg=kg;row.reps=min}
  return plan('load','All sets reached '+max+' reps. Add '+step+' kg and return to '+min+' reps.');
}

// A suggestion can prepare the load fields. Completed reps and effort must stay independent.
export function targetWeights(draft,plan){
  const result=draft.map(row=>({...row}));
  const stride=plan.uni?2:1;
  const weights=new Map(plan.rows.map(r=>[r.id,r.kg]));
  const last=Math.max(...plan.rows.map(r=>Number(r.id.replace(/^[LR]/,''))));
  for(let i=result.length/stride+1;i<=last;i++)result.push(...emptyRows(plan.uni,i));
  let filled=0;
  for(const r of result){
    if(weights.has(r.id)&&(r.kg===''||r.kg==null)){
      r.kg=weights.get(r.id);
      filled++;
    }
  }
  return {rows:result,filled};
}

export function targetScore(session){
  const t=session.target;
  if(!t?.rows.length||t.plate!==(session.plate||''))return null;
  const logged=new Map(session.rows.map(row=>[row.id,row]));
  const missed=t.rows.filter(row=>{
    const actual=logged.get(row.id);
    return !actual||actual.kg!==row.kg||actual.reps<row.reps;
  });
  return {met:t.rows.length-missed.length,total:t.rows.length,missed};
}

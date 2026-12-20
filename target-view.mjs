import {canAddLoad,goalKey,matchingSession,nextTarget,readGoal,targetScore,targetWeights} from './targets.mjs';

const $=id=>document.getElementById(id);
const label=row=>row.kg+' kg × '+row.reps;
const node=(tag,text,cls='')=>{
  const el=document.createElement(tag);
  el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
const range=g=>(g.min===g.max?g.max:g.min+'–'+g.max)+' reps';
export function resultText(session,details=false){
  const score=targetScore(session);
  if(!score)return details&&session.target?'Plate type changed. Target comparison hidden.':'';
  const summary=score.met+' of '+score.total+' set '+(score.total===1?'target':'targets')+' reached';
  if(!details||!score.missed.length)return summary;
  const missed=score.missed.map(r=>(session.uni?r.id:'Set '+r.id)+' · '+label(r));
  return summary+'\nUnmet '+(missed.length===1?'target':'targets')+' · '+missed.join(' / ');
}

function editGoal(m,persist,refresh){
  const key=goalKey(m),active=m.goals?.[key];
  const load=canAddLoad(m.profile);
  $('goalFor').textContent=[m.gym,m.name,m.brand,m.station,m.profile,m.uni?'Unilateral':'Bilateral'].filter(Boolean).join(' · ');
  $('goalError').textContent='';
  $('minReps').value=active?.min??8;
  $('maxReps').value=active?.max??12;
  $('incrementField').hidden=$('increment').disabled=!load;
  $('increment').value=active?.step||'';
  $('stepHelp').textContent=load?
    'Leave blank for reps only. A weight increase applies when all sets reach the top at the same load.'+
    (m.uni?' Each pair must include both sides.':''):
    'This resistance profile uses rep targets only.';
  $('disableGoal').hidden=!active;
  function update(value){
    const before=m.goals;
    m.goals={...before};
    if(value)m.goals[key]=value;
    else delete m.goals[key];
    if(!persist()){m.goals=before;return}
    $('goalDialog').close();
    refresh();
    $('editGoal').focus({preventScroll:true});
  }
  $('goalForm').onsubmit=e=>{
    e.preventDefault();
    let goal;
    try{goal=readGoal($('minReps').value,$('maxReps').value,load?$('increment').value:0)}
    catch(error){$('goalError').textContent=error.message;return}
    update(goal);
  };
  $('disableGoal').onclick=()=>update(null);
  $('goalDialog').showModal();
}

let previousView;
export function showTarget(m,persist,refresh,message){
  const key=goalKey(m),goal=m.goals?.[key],plan=nextTarget(m),prev=matchingSession(m);
  const view=JSON.stringify([m.id,key,goal,prev?.id,plan?.plate]);
  if(view!==previousView)$('plan').open=false;
  previousView=view;
  $('goals').classList.toggle('inactive',!goal);
  $('goalName').textContent=goal?'Next target · '+range(goal):'';
  $('editGoal').textContent=goal?'Edit goal':'+ Set a rep goal';
  $('editGoal').onclick=()=>editGoal(m,persist,()=>showTarget(m,persist,refresh,message));
  $('goalEmpty').hidden=!goal||!!plan;
  const plate=m.draftPlates?.[m.uni]||m.plate;
  $('goalEmpty').textContent='Save a '+(m.uni?'unilateral':'bilateral')+' session'+(plate?' with '+plate+' plates':'')+' to get your first target.';
  $('plan').hidden=!plan;
  $('planRows').replaceChildren();
  $('highlights').replaceChildren();
  $('fillWeights').onclick=null;
  if(!plan)return;
  const date=new Date(prev.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  $('targetSource').textContent=[date,m.profile,plan.plate].filter(Boolean).join(' · ');
  $('why').textContent=plan.reason;
  if(plan.kind==='load')$('highlights').textContent=label(plan.rows[0])+' on every set';
  if(plan.kind==='repeat')$('highlights').textContent='Repeat last session';
  for(const [i,row] of plan.rows.entries()){
    const before=prev.rows[i],changed=row.kg!==before.kg||row.reps!==before.reps;
    const id=m.uni?row.id:'Set '+row.id;
    if(plan.kind==='reps'&&changed){
      const badge=node('b','');
      badge.append(node('i',id,m.uni?row.id[0]:''),document.createTextNode(label(row)));
      $('highlights').append(badge);
    }
    const tr=document.createElement('tr'),th=node('th',id);
    th.scope='row';
    tr.append(th,node('td',label(before)),node('td',label(row),changed?'changed':''));
    $('planRows').append(tr);
  }
  $('fillWeights').onclick=()=>{
    const before=m.drafts[m.uni],next=targetWeights(before,plan);
    if(!next.filled)return message('Target weight fields are already filled.');
    m.drafts[m.uni]=next.rows;
    if(!persist()){m.drafts[m.uni]=before;return}
    refresh();
    message('Filled '+next.filled+' blank weight '+(next.filled===1?'field.':'fields.'));
    const blank=next.rows.findIndex(r=>r.reps===''&&r.kg!=='');
    if(blank>=0)$('rows').querySelectorAll('input[aria-label$=" reps"]')[blank]?.focus({preventScroll:true});
    $('rows').scrollIntoView({block:'nearest'});
  };
}

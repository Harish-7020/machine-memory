import {describeSet,filterWorkouts} from './core.mjs';
import {dayLabel} from './dashboard.mjs';
import {historyDashboard,readHistory,workoutStats} from './hevy-history.mjs';

const $=id=>document.getElementById(id);
const number=n=>n.toLocaleString(undefined,{maximumFractionDigits:1});
const stamp=w=>new Date(w.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
const range=(a,b)=>{
  const year=d=>new Date(d*86400000).getUTCFullYear();
  const label=d=>dayLabel(d)+(year(a)!==year(b)?' '+year(d):'');
  return label(a)+(a===b?'':' – '+label(b));
};
const count=(n,unit)=>number(n)+' '+unit+(n===1?'':'s');
const node=(tag,cls,text)=>{
  const el=document.createElement(tag);
  el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
};
function action(title,run,cls='text'){
  const b=node('button',cls,title);
  b.type='button';b.onclick=run;
  return b;
}
function item(title,subtitle,info,onClick){
  const b=action('',onClick,'historyRow');
  const label=node('span','rowLabel');
  label.append(node('b','',title),node('small','',subtitle));
  b.append(label,node('span','rowInfo',info),node('span','rowArrow','›'));
  return b;
}
function list(root,items,build,empty){
  let limit=6;
  const draw=()=>{
    root.replaceChildren(...items.slice(0,limit).map(build));
    if(!items.length)root.append(node('p','small',empty));
    if(items.length>limit)root.append(action('Show more ('+(items.length-limit)+')',()=>{limit+=12;draw()},'text full'));
  };
  draw();
}

function drawActivity(data,metric){
  const bins=data.buckets;
  const max=Math.max(1,...bins.map(x=>x[metric]));
  const unit=metric==='volume'?' kg':'';
  for(const b of $('activityMode').children)b.setAttribute('aria-pressed',String(metric===b.value));
  $('activityChart').replaceChildren(...bins.map(bin=>{
    const label=range(bin.first,bin.last),value=bin[metric];
    const col=node('div','activityCol');
    col.title=label+' · '+number(value)+unit;
    col.setAttribute('aria-label',col.title);
    const meter=node('div','activityMeter'),bar=node('i','');
    bar.style.height=value?Math.max(2,value/max*100)+'%':'0';
    meter.append(bar);
    col.append(node('b','',number(value)),meter,node('small','',dayLabel(bin.first)));
    return col;
  }));
  $('activityChart').scrollLeft=$('activityChart').scrollWidth;
  const span=bins[0].last-bins[0].first+1;
  $('activityLegend').textContent=(metric==='volume'?'Volume in kg':metric==='sets'?'Sets':'Workouts')+
    (span===1?' per day':span===7?' per week':' per '+span+' days')+
    (span>1?' · Dates mark the start of each interval.':'');
}

function drawSummary(data,complete){
  const {start,end,summary,previous}=data;
  const dates=$('historyDates');
  dates.replaceChildren(node('span','',range(start,end)));
  if(previous&&complete)dates.append(node('span','','Compared with '+range(start-(end-start+1),start-1)));
  else dates.append(node('span','',complete?'Full history':'Loaded workouts only'));
  const root=$('historyTotals');
  root.replaceChildren();
  for(const [key,label] of [['days','Training days'],['workouts','Workouts'],['sets','Sets'],['volume','Volume (kg)']]){
    const el=node('div','historyStat');
    el.append(node('small','',label),node('strong','',number(summary[key])));
    if(previous&&complete){
      const diff=summary[key]-previous[key];
      el.append(node('span',diff>0?'increase':'',diff?(diff>0?'+':'−')+number(Math.abs(diff))+' vs prior':'No change'));
    }
    root.append(el);
  }
}

// Practice uses only the sample workspace. Nothing in this view is persisted.
export function exampleHistory(machines){
  return machines.flatMap(m=>m.sessions.map(s=>({id:s.id,title:m.name+' session',date:s.date,
    exercises:[{title:m.name,template:m.name,sets:s.rows.map(r=>({kg:r.kg,reps:r.reps,rpe:r.rpe}))}]})));
}

export function createHistory(read){
  let history=null,data=null,controller=null,days=28,metric='workouts',gym='',gyms=[],demo=false;
  const groups=new Map(),dialog=$('historyDetail'),detail=$('historyContent');
  dialog.onclose=()=>{detail.replaceChildren();$('historyDetailTitle').textContent=''};
  const gymOptions=()=>[...new Set([...gyms,...groups.values()])].sort((a,b)=>a.localeCompare(b));
  function inspect(title){
    detail.replaceChildren();
    $('historyDetailTitle').textContent=title;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function workout(w){
    inspect(w.title||'Workout');
    const stats=workoutStats(w);
    detail.append(node('p','small',new Date(w.date).toLocaleString()+' · '+count(stats.sets,'set')+' · '+number(stats.volume)+' kg'));
    const form=node('form','groupForm'),label=node('label','','Gym for this visit');
    const input=node('input',''),choices=node('datalist','');
    input.placeholder='Choose or type a gym';
    input.autocomplete='off';input.maxLength=80;
    input.value=groups.get(w.id)||'';
    choices.id='visitGyms';input.setAttribute('list',choices.id);
    choices.append(...gymOptions().map(g=>new Option(g,g)));
    label.append(input);
    form.append(label,choices,node('button','outline','Apply'));
    form.onsubmit=e=>{
      e.preventDefault();
      const name=input.value.trim();
      if(name)groups.set(w.id,name);
      else groups.delete(w.id);
      if(gym&&!gymOptions().includes(gym))gym='';
      dialog.close();draw();
    };
    detail.append(form,node('small','','Only visible here until reload or disconnect. Leave blank to remove the label.'));
    for(const exercise of w.exercises){
      const block=node('section','historyExercise');
      block.append(node('h3','',exercise.title));
      for(const [i,set] of exercise.sets.entries()){
        const line=node('div','detailSet');
        line.append(node('b','',i+1),node('span','',describeSet(set)||'No set details'));
        block.append(line);
      }
      detail.append(block);
    }
  }
  function exercise(group){
    inspect(group.title);
    detail.append(node('p','small',count(group.visits.length,'workout')+' · '+count(group.sets,'set')+' · Choose a date to view the workout.'));
    for(const visit of group.visits){
      const loads=visit.sets.map(s=>s.kg).filter(Number.isFinite);
      const reps=visit.sets.map(s=>s.reps).filter(Number.isFinite);
      const info=[loads.length?'Max '+number(Math.max(...loads))+' kg':'',reps.length?count(reps.reduce((a,b)=>a+b,0),'rep'):''].filter(Boolean);
      detail.append(item(stamp(visit.workout),info.join(' · ')||visit.workout.title,count(visit.sets.length,'set'),()=>workout(visit.workout)));
    }
  }
  function drawList(){
    const matches=new Set(filterWorkouts(data.current,$('workoutFilter').value).map(w=>w.id));
    const rows=data.current.filter(w=>matches.has(w.id));
    $('workoutCount').textContent=rows.length+' of '+data.current.length;
    list($('historyList'),rows,w=>item(w.title||'Workout',[stamp(w),groups.get(w.id)].filter(Boolean).join(' · '),
      count(workoutStats(w).sets,'set'),()=>workout(w)),'No workouts match your search.');
  }
  function controls(){
    const busy=!!controller,more=history&&history.page<history.pages;
    $('refreshHistory').hidden=demo||busy;
    $('moreHistory').hidden=busy||!more;
    $('stopHistory').hidden=!busy;
    $('historyStatus').textContent=(busy?'Loading Hevy history… ':'')+(history?
      count(history.workouts.length,'workout')+' loaded'+(demo?' · Sample data':' · Page '+history.page+' of '+history.pages)+
      (more?' · Load older for more history.':'')+(history.skipped?' · '+history.skipped+' invalid entries skipped.':''):'');
    $('historyBody').hidden=!history;
    $('historyGym').hidden=!history;
  }
  function draw(){
    controls();
    for(const b of $('historyRanges').children)b.setAttribute('aria-pressed',String(+b.value===days));
    if(!history)return;
    data=historyDashboard(history.workouts,{days,groups,gym});
    const complete=history.page===history.pages&&!history.skipped;
    const filter=$('historyGym');
    filter.replaceChildren(new Option('All gyms',''),...gymOptions().map(g=>new Option(g,g)));
    filter.value=gym;
    drawSummary(data,complete);
    const blank=$('historyBlank');
    blank.hidden=!!data.current.length;
    $('historyInsights').hidden=!data.current.length;
    blank.replaceChildren();
    if(!data.current.length){
      blank.append(node('h2','','No matching workouts'),node('p','',gym?'Open a workout under All gyms and give it this gym label for the current visit.':
        history.workouts.length?'Try a longer period to see older workouts.':'No workouts found in the loaded history.'));
      if(gym||days)blank.append(action('Show all loaded workouts',()=>{gym='';days=0;draw()}));
    }
    drawActivity(data,metric);
    drawList();
    $('exerciseCount').textContent=count(data.exercises.length,'exercise');
    list($('exerciseList'),data.exercises,g=>item(g.title,count(g.sets,'set'),count(g.visits.length,'workout'),()=>exercise(g)),'No exercises in this period.');
  }
  function stop(){
    controller?.abort();controller=null;
    controls();
  }
  async function load(older=false){
    stop();
    const request=new AbortController();
    controller=request;
    $('historyError').textContent='';
    controls();
    try{
      await readHistory({read,history:older?history:null,signal:request.signal,onPage:page=>{
        history=page;
        draw();
      }});
    }catch(error){
      if(!request.signal.aborted)$('historyError').textContent=error.message;
    }finally{
      if(controller===request){controller=null;draw()}
    }
  }
  function close(forget=false){
    stop();
    if(dialog.open)dialog.close();
    $('history').hidden=true;
    if(forget||demo){
      history=data=null;groups.clear();gyms=[];gym='';days=28;metric='workouts';demo=false;
      $('workoutFilter').value='';
      for(const id of ['historyDetailTitle','historyContent','historyList','exerciseList','historyDates','historyTotals',
        'activityChart','historyGym','historyStatus','historyError','workoutCount','exerciseCount','historyBlank'])$(id).replaceChildren();
      $('historyBody').hidden=true;
    }
  }
  function open(machines,sample){
    if(sample!==demo)close(true);
    demo=sample;
    gyms=machines.map(m=>m.gym);
    if(!gymOptions().includes(gym))gym='';
    $('history').hidden=false;
    $('historySource').textContent=demo?'Hevy preview · Sample data':'Hevy · Read only';
    if(demo)history={page:1,pages:1,workouts:exampleHistory(machines)};
    draw();
    if(!history)load();
    $('historyTitle').tabIndex=-1;
    $('historyTitle').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  for(const b of $('historyRanges').children)b.onclick=()=>{days=+b.value;draw()};
  for(const b of $('activityMode').children)b.onclick=()=>{metric=b.value;drawActivity(data,metric)};
  $('refreshHistory').onclick=()=>load();
  $('moreHistory').onclick=()=>load(true);
  $('stopHistory').onclick=()=>{stop();draw()};
  $('workoutFilter').oninput=drawList;
  $('historyGym').onchange=e=>{gym=e.target.value;draw()};
  return {open,close};
}

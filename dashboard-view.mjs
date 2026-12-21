import {gymDashboard,idleMachines,trendValues,calendarDay,dayLabel,periods} from './dashboard.mjs';

const periodName={7:'7 days',28:'4 weeks',84:'12 weeks'};
const $=id=>document.getElementById(id);
const option=(value,title)=>new Option(title,String(value));
const node=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  return el;
};
const machineID=m=>[m.brand,m.station].filter(Boolean).join(' · ');
const machineName=m=>[m.name,machineID(m)].filter(Boolean).join(' · ');
const ageLabel=age=>age===null?'Never logged':age===0?'Today':age===1?'Yesterday':age+' days ago';
const count=(n,unit)=>n+' '+unit+(n===1?'':'s');
const dateRange=(from,to)=>dayLabel(from)+' – '+dayLabel(to);
const changeText=delta=>delta>0?'+'+delta:delta<0?'−'+Math.abs(delta):'0';

function recordText({row,previous,kind,side}){
  const label=side?side+' · ':'';
  if(kind==='reps')return label+previous.reps+' → '+row.reps+' reps at '+row.kg+' kg';
  return label+previous.kg+' → '+row.kg+' kg'+(kind==='assistance'?' assist':'');
}

function machineButton(machine,onOpen){
  const b=node('button','gymRow');
  b.type='button';
  b.onclick=onOpen;
  const body=node('span','gymMachine');
  body.append(node('b','',machine.name),node('small','',machineID(machine)));
  b.append(body);
  return b;
}

function renderList(id,items,limit,empty,makeRow){
  const root=$(id);
  root.replaceChildren();
  if(!items.length){root.append(node('p','gymEmpty',empty));return}
  const list=node('div','gymList');
  const more=node('button','text gymMore');
  const draw=expanded=>{
    list.replaceChildren(...items.slice(0,expanded?items.length:limit).map(makeRow));
    more.textContent=expanded?'Show fewer':'Show all '+count(items.length,id==='recordList'?'session':'machine');
    more.setAttribute('aria-expanded',String(expanded));
    more.onclick=()=>draw(!expanded);
  };
  draw(false);
  root.append(list);
  if(items.length>limit)root.append(more);
}

function resetTrend(){
  for(const id of ['gymTrendSetup','gymChanges','gymTrendChart','gymTrendHint'])$(id).replaceChildren();
  $('gymTrendSetup').onchange=$('gymLoad').onclick=$('gymReps').onclick=null;
}

// Release the session references held by controls when leaving this view.
export function clearDashboard(){
  resetTrend();
  $('idleDays').onchange=null;
  for(const id of ['gymName','gymPeriod','gymRanges','gymMetrics','gymUsage','usageList','gymRecordCount','recordList','idleList']){
    $(id).replaceChildren();
  }
}

function drawTrend(trend,metric,open){
  const {points,sides,assisted}=trendValues(trend,metric);
  const unit=metric==='load'?'kg':'reps';
  const comparison=$('gymChanges'),chart=$('gymTrendChart');
  const max=points.reduce((n,p)=>Math.max(n,...p.values.filter(Number.isFinite)),1);
  const detail=node('small','gymSetupDetail',$('gymTrendSetup').selectedOptions[0].text);
  comparison.replaceChildren(detail);
  chart.replaceChildren();
  $('gymLoad').textContent=trend.profile==='Assisted bodyweight'?'Min assist':'Peak kg';
  $('gymLoad').setAttribute('aria-pressed',String(metric==='load'));
  $('gymReps').setAttribute('aria-pressed',String(metric==='reps'));
  for(const {side,first,last,change} of sides){
    const chip=node('div','gymChange');
    if(side)chip.append(node('b',side,side==='L'?'Left':'Right'));
    if(change===null)chip.append(node('span','',last==null?'No sets':last+' '+unit+' · One log'));
    else{
      const text=first+' → '+last+' '+unit+(assisted?' assist':'');
      const gain=assisted?change<0:change>0;
      chip.append(node('span','',text),node('strong',gain?'positive':'',change?changeText(change):'Even'));
    }
    comparison.append(chip);
  }
  for(const {session,values} of points){
    const label=dayLabel(calendarDay(session.date));
    const b=node('button','gymPoint');
    const full=new Date(session.date).toLocaleString();
    b.title=full;
    b.setAttribute('aria-label','View '+full+' · '+values.map((v,i)=>[sides[i].side,v==null?'Skipped':v+' '+unit].filter(Boolean).join(' ')).join(', '));
    b.onclick=()=>open(trend.machine,session);
    const bars=node('span','gymBars');
    for(const [i,value] of values.entries()){
      const bar=node('i',sides[i].side);
      bar.style.height=value==null?'0':Math.max(2,100*value/max)+'%';
      bars.append(bar);
    }
    b.append(node('span','',values.map(v=>v??'–').join(' / ')),bars,node('small','',label));
    chart.append(b);
  }
  chart.scrollLeft=chart.scrollWidth;
  $('gymTrendHint').textContent='First to latest logged value · '+count(points.length,'log')+'. Select a date to see the sets.'+
    (trend.uni?' A dash means that side was skipped.':'')+(assisted?' Lower assistance means less help.':'');
}

// The dashboard has no separate data store. Only the current view controls live here.
export function showDashboard({list,gym,view,open}){
  $('gymName').textContent=gym;
  let data;
  function renderIdle(){
    const idle=idleMachines(data.inventory,view.idle);
    renderList('idleList',idle,4,'Every machine was logged in the last '+view.idle+' days.',item=>{
      const b=machineButton(item.machine,()=>open(item.machine));
      b.append(node('span','gymAge',ageLabel(item.age)),node('span','gymChevron','›'));
      return b;
    });
  }
  function redraw(){
    data=gymDashboard(list,gym,view.days);
    const {summary,previous,used,recent,trends,start,end,days}=data;
    $('gymPeriod').replaceChildren(node('span','',dateRange(start,end)),
      node('span','','Compared with '+dateRange(start-days,start-1)));
    for(const button of $('gymRanges').children)button.setAttribute('aria-pressed',String(+button.value===days));
    const metrics=$('gymMetrics');metrics.replaceChildren();
    for(const [key,label] of [['days','Training days'],['logs','Machine logs'],['records','New records']]){
      const block=node('div','gymMetric');
      const delta=summary[key]-previous[key];
      const score=node('div','gymNumber');
      score.append(node('strong','',summary[key]));
      if(delta)score.append(node('span',delta>0?'gymDelta':'gymDelta lower',changeText(delta)));
      block.append(node('span','',label),score,node('small','','Prior '+previous[key]));
      metrics.append(block);
    }
    $('gymUsage').textContent=used.length+' of '+data.inventory.length+' used';
    renderList('usageList',used,4,'Save a session at this gym to see machine usage for this period.',item=>{
      const b=machineButton(item.machine,()=>open(item.machine));
      const meter=node('span','gymMeter');
      const bar=node('i');bar.style.width=(100*item.logs/used[0].logs)+'%';meter.append(bar);
      b.firstChild.append(meter);
      b.append(node('span','gymCount',count(item.logs,'log')),node('span','gymChevron','›'));
      return b;
    });
    $('gymRecordCount').textContent=recent.length?count(recent.length,'session'):'';
    renderList('recordList',recent,3,'A heavier set, lower assistance or more reps at the same weight will appear here.',e=>{
      const b=machineButton(e.machine,()=>open(e.machine,e.session));
      const details=node('span','gymWins');
      for(const event of e.events)details.append(node('span','',recordText(event)));
      b.firstChild.append(details);
      b.append(node('small','gymRecordDate',dayLabel(e.day)),node('span','gymChevron','›'));
      b.title=[e.session.profile??e.machine.profile,e.session.plate,new Date(e.session.date).toLocaleString()].filter(Boolean).join(' · ');
      return b;
    });
    $('gymTrendBody').hidden=!trends.length;
    $('gymTrendEmpty').hidden=!!trends.length;
    resetTrend();
    const select=$('gymTrendSetup');
    for(const [i,t] of trends.entries()){
      const title=[machineName(t.machine),t.uni?'Unilateral':'Bilateral',t.profile,t.plate].filter(Boolean).join(' · ');
      select.add(option(i,title));
    }
    if(trends.length){
      select.value=String(Math.max(0,trends.findIndex(t=>t.key===view.setup)));
      const chart=()=>{
        const t=trends[+select.value];view.setup=t.key;
        drawTrend(t,view.metric,open);
      };
      select.onchange=chart;
      $('gymLoad').onclick=()=>{view.metric='load';chart()};
      $('gymReps').onclick=()=>{view.metric='reps';chart()};
      chart();
    }
    renderIdle();
  }
  $('gymRanges').replaceChildren(...periods.map(days=>{
    const button=node('button','',periodName[days]);
    button.value=days;
    button.onclick=()=>{view.days=days;redraw()};
    return button;
  }));
  $('idleDays').value=String(view.idle);
  $('idleDays').onchange=e=>{view.idle=+e.target.value;renderIdle()};
  redraw();
}

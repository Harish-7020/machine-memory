import {createHistory} from './hevy-view.mjs';
import {showDashboard,clearDashboard} from './dashboard-view.mjs';
import {matchingSession,nextTarget} from './targets.mjs';
import {resultText,showTarget} from './target-view.mjs';
import {copyAcross,pinnedFirst,prepareMachine,switchMode,activateMachine,makeSession,matchedReps,profiles,brands,plates,hasPlates,emptyRows,validate,machineRecords,improvement,samples,repeatRows,chartValues,findMachines,filterWorkouts,describeSet} from './core.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=items=>items.map(v=>'<option>'+esc(v)+'</option>').join('');
const press=(id,value)=>$(id).setAttribute('aria-pressed',String(value));
const fmt=d=>new Date(d).toLocaleDateString(undefined,{day:'numeric',month:'short'});
const uuid=()=>crypto.randomUUID();
const key='machine-memory-v1';
const blank=()=>({list:[],active:null,scale:'rpe'});
let local=JSON.parse(localStorage.getItem(key)||'null')||blank();
let demo={list:samples(),active:'example0',scale:'rpe'}, db=local, timer, editId;
let dashboardOpen=false,historyOpen=false;
const hevyHistory=createHistory((page,signal)=>api('workouts?page='+page,undefined,signal));
const dashboardView={days:28,idle:14,metric:'load'};
const sample=()=>db===demo;
const current=()=>db.list.find(m=>m.id===db.active);
const linkMap=new Map(),previews=new Map();
function showComparison(){
  const panel=$('compare'),m=current(),view=previews.get(m?.id);
  panel.hidden=sample()||!m;
  panel.replaceChildren();
  if(panel.hidden)return;
  const last=matchingSession(m);
  panel.innerHTML=view?`<div class="line"><b>Hevy · This visit only</b><button class="text" id="dismiss">Remove</button></div>
    <small>${esc(view.label)}</small><p>${esc(view.sets.join(' / '))}</p>
    ${last?'<small>Last local session · '+esc(fmt(last.date))+'</small><p>'+last.rows.map(r=>esc(r.id)+' · '+esc(r.kg)+' kg × '+esc(r.reps)).join(' / ')+'</p>':''}
    <small>Hevy sets are shown as logged. Left and right assignments stay manual.</small>`:'';
  if(view)$('dismiss').onclick=()=>{previews.delete(m.id);showComparison()};
  const b=document.createElement('button');b.className='text full';b.textContent=view?'Choose another exercise':'Compare with Hevy history';b.onclick=()=>account();panel.append(b);
}
const message=text=>{
  $('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);
  timer=setTimeout(()=>$('toast').hidden=true,3400);
};
function persist(){
  if(!sample())try{localStorage.setItem(key,JSON.stringify(db))}
  catch{alert('Storage unavailable. Export your log before closing.');return false}
  return true;
}
const settings=m=>[[m.seat,'Seat'],[m.back,'Backrest'],[m.pad,'Pad']].filter(x=>x[0]).map(([n,k])=>k+' '+n);
function illustration(plate){
  return `<svg viewBox="0 0 245 200" aria-hidden="true" fill="none" stroke="#627997" stroke-width="1.3">
  <g transform="rotate(-15 130 100)" opacity=".52">${plate?
  [103,127,151].map((x,i)=>`<g transform="translate(${x} 108)"><ellipse rx="54" ry="84" fill="#20252e"/><ellipse rx="45" ry="71"/><ellipse rx="19" ry="30"/><ellipse rx="8" ry="13" stroke="#2a9eff" stroke-width="3"/></g>`).join(''):
  '<path d="M83 -30V200 M95 -30V200 M165 -30V200 M177 -30V200"/>'+Array.from({length:8},(_,i)=>`<g transform="translate(0 ${i*23+14})"><rect x="52" width="155" height="19" rx="5" fill="#20252e"/><circle cx="129" cy="9" r="4" fill="${i===3?'#2a9eff':'none'}"/>${i===3?'<path stroke="#2a9eff" stroke-width="6" stroke-linecap="round" d="M129 9l-15 8h-25"/>':''}</g>`).join('')}
</g></svg>`;
}
let metric='load',example=0;
function preview(index){
  example=index;
  const m=samples()[index];
  press('station1',index===0);press('station2',index===2);
  const last=m.sessions[0];
  $('previewData').innerHTML=`<div class="blueprint">
    <svg viewBox="0 0 176 190" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="rail"><stop stop-color="#60758d"/><stop offset=".42" stop-color="#d6e3f1"/><stop offset="1" stop-color="#354759"/></linearGradient>
        <linearGradient id="slab" x2=".2" y2="1"><stop stop-color="#667d98"/><stop offset=".22" stop-color="#35475e"/><stop offset="1" stop-color="#253444"/></linearGradient>
      </defs>
      <g transform="translate(14 5) skewY(-6)">
      <rect x="25" width="9" height="185" rx="3" fill="url(#rail)"/><rect x="114" width="9" height="185" rx="3" fill="url(#rail)"/>
      <rect x="69" width="10" height="180" fill="url(#rail)"/>
      ${Array.from({length:9},(_,i)=>{
        const active=i===(index===0?5:4);
        return `<g transform="translate(0 ${27+17*i})">
          <path fill="#586e87" d="M5 1l10-6h130l-10 6z"/>
          <path fill="#142232" d="M135 1l10-6v14l-10 6z"/>
          <rect x="3" width="133" height="15" rx="3" stroke="${active?'#2a9eff':'#72879b'}" stroke-width=".6" fill="url(#slab)"/>
          <text x="15" y="11" font-weight="600" font-size="9" fill="${active?'#2a9eff':'#dde8fb'}">${(i+1)*5}</text>
          <circle cx="70" cy="7.5" r="4" fill="#101720" stroke="#8596ad"/>
          </g>`;
      }).join('')}<g transform="translate(0 ${27+17*(index===0?5:4)})"><path d="M70 7l-21 10" stroke="#229eff" stroke-width="4"/><circle cx="48" cy="18" r="8" fill="#0075d5"/><circle cx="45" cy="19" r="7" fill="#65baff"/></g></g>
    </svg>
    <dl>${settings(m).map(s=>`<div><dt>${s.split(' ')[0]}</dt><dd>${s.split(' ')[1]}</dd></div>`).join('')}</dl></div>
    <div class="sampleSets">${last.rows.slice(0,2).map(r=>`<div><small>${r.id==='L1'?'Left':'Right'} · Last time</small><strong>${r.kg} kg × ${r.reps}</strong></div>`).join('')}</div>`;
}
$('station1').onclick=()=>preview(0);
$('station2').onclick=()=>preview(2);
preview(0);
function find(){
  const hits=findMachines(db.list,$('machineQuery').value);
  const box=$('matches');box.replaceChildren();
  if(!hits.length){
    box.textContent='No matches for this search. ';
    const reset=document.createElement('button');reset.textContent='Show all machines';
    reset.onclick=()=>{$('machineQuery').value='';find();$('machineQuery').focus()};box.append(reset);return;
  }
  for(const m of hits){
    const b=document.createElement('button');b.className='full';
    b.innerHTML='<b>'+(m.pinned?'★ ':'')+esc(m.name)+'</b><small>'+esc([m.gym,m.brand,m.station,m.profile].filter(Boolean).join(' · '))+'</small>';
    b.onclick=()=>{$('finder').close();select(m.id)};
    box.append(b);
  }
}
$('find').onclick=()=>{$('machineQuery').value='';find();$('finder').showModal()};
$('machineQuery').oninput=find;
$('machineQuery').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&$('matches').querySelectorAll('.full').length===1){e.preventDefault();$('matches').firstElementChild.click()}};

function render(historyPlate,overview=false){
  if(historyOpen){hevyHistory.close();historyOpen=false}
  const m=current(),gyms=[...new Set(db.list.map(x=>x.gym))];
  $('sidebar').hidden=!m;
  document.querySelector('main').classList.toggle('empty',!m);
  if(dashboardOpen)clearDashboard();
  dashboardOpen=!!m&&overview;
  $('welcome').hidden=!!m;$('live').hidden=!m||dashboardOpen;$('demo').hidden=!sample();
  $('dashboard').hidden=!dashboardOpen;
  $('sidebar').classList.toggle('overview',dashboardOpen);
  press('showGym',dashboardOpen);press('showLog',!dashboardOpen);
  $('gymFilter').innerHTML=options(gyms.length?gyms:['No gyms yet']);
  $('gymFilter').disabled=!gyms.length;
  $('examples').hidden=sample()||!m;
  $('machines').innerHTML='';showComparison();
  $('connect').hidden=sample();$('connect').disabled=sample();
  if(!m){preview(example);$('hero').replaceChildren();$('rows').replaceChildren();$('past').replaceChildren();return;}
  prepareMachine(m);
  $('gymFilter').value=m.gym;
  pinnedFirst(db.list).filter(x=>x.gym===m.gym).forEach(x=>{
    const button=document.createElement('button');
    button.setAttribute('aria-pressed',String(!dashboardOpen&&m===x));
    button.innerHTML=`<span class="badge" aria-hidden="true">${esc(x.name.slice(0,2).toUpperCase())}</span><b>${x.pinned?'<span class="star" aria-label="Pinned">★</span> ':''}${esc(x.name)}<small>${esc([x.brand,x.station].filter(Boolean).join(' · '))}</small></b>`;
    button.onclick=()=>select(x.id);$('machines').append(button);
    if(x===m&&window.innerWidth<831)$('machines').scrollLeft=button.offsetLeft-$('machines').offsetLeft;
  });
  if(dashboardOpen){
    showDashboard({list:db.list,gym:m.gym,view:dashboardView,open:(machine,session)=>{
      select(machine.id);
      if(session)openRecord(machine.sessions.indexOf(session));
      else{
        const heading=$('hero').querySelector('h1');
        heading.tabIndex=-1;heading.focus({preventScroll:true});
        $('hero').scrollIntoView({block:'nearest'});
      }
    }});
    return;
  }
  $('hero').innerHTML=illustration(hasPlates(m.profile))+`
    <div class="line"><span class="eyebrow">${esc([m.gym,m.station].filter(Boolean).join(' / '))}</span><div class="tools"><button id="pin" aria-label="${m.pinned?'Unpin machine':'Pin machine'}" aria-pressed="${!!m.pinned}" title="${m.pinned?'Unpin':'Pin to top'}">${m.pinned?'★':'☆'}</button><button id="edit">Edit setup</button></div></div>
    <h1>${esc(m.name)}</h1><p>${esc([m.brand,m.profile,m.plate].filter(Boolean).join(' · '))}</p>
    <div class="chips">${settings(m).map(v=>'<span>'+esc(v)+'</span>').join('')}</div>
    ${m.note?'<p class="notes">'+esc(m.note)+'</p>':''}`;
  $('pin').onclick=()=>{m.pinned=!m.pinned;if(!persist()){m.pinned=!m.pinned;return}render($('historyPlate')?.value);$('pin').focus({preventScroll:true});message(m.pinned?'Pinned to the top of this gym.':'Machine unpinned.')};
  $('edit').onclick=()=>editor(m);
  showRows();return historyView(historyPlate);
}
function select(id,overview=false){db.active=id;activateMachine(current());persist();render(undefined,overview)}
$('showGym').onclick=()=>render(undefined,true);
$('showLog').onclick=()=>render();
$('gymFilter').onchange=e=>select(pinnedFirst(db.list).find(m=>m.gym===e.target.value).id,dashboardOpen);
$('try').onclick=()=>{demo={list:samples(),active:'example'+example,scale:'rpe'};db=demo;render()};
$('examples').onclick=()=>{if(!demo.list.length)return $('try').click();db=demo;render()};
$('leave').onclick=()=>{db=local;render()};
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
const form=$('editForm'),f=name=>form.elements.namedItem(name);
f('brand').innerHTML=options(brands);f('profile').innerHTML=options(profiles);
$('sessionPlate').innerHTML=f('plate').innerHTML=options(plates);
function dependencies(){
  $('plateField').hidden=!hasPlates(f('profile').value);
  $('custom').hidden=f('brand').value!=='Other';
  f('custom').required=!$('custom').hidden;
}
f('brand').onchange=f('profile').onchange=dependencies;
function editor(m){
  editId=m?.id;form.reset();
  $('editorError').textContent='';
  $('gyms').innerHTML=options([...new Set(db.list.map(x=>x.gym))]);
  $('editTitle').textContent=m?'Edit machine':'New machine';
  $('remove').hidden=$('duplicate').hidden=!m;
  f('gym').value=current()?.gym||'';
  if(m){
    for(const k of ['gym','name','station','profile','seat','back','pad','note'])f(k).value=m[k]||'';
    f('brand').value=brands.includes(m.brand)?m.brand:'Other';
    if(f('brand').value==='Other')f('custom').value=m.brand;
    f('plate').value=m.plate||plates[0];
    f('mode').value=m.defaultUni?'Unilateral':'Bilateral';
  }
  dependencies();$('editor').showModal();
}
for(const id of ['add','first'])$(id).onclick=()=>editor();
$('duplicate').onclick=()=>{
  editId=null;
  $('remove').hidden=$('duplicate').hidden=true;
  $('editTitle').textContent='Copy machine setup';
  $('editorError').textContent='';
  f('station').value='';f('gym').focus();f('gym').select();
};
form.onsubmit=e=>{
  e.preventDefault();
  const v=Object.fromEntries([...new FormData(form)].map(([k,value])=>[k,value.trim()]));
  if(v.brand==='Other')v.brand=v.custom;
  if(!v.gym||!v.name||!v.brand){$('editorError').textContent='Enter a gym, machine and brand.';return}
  if(!hasPlates(v.profile))v.plate='';
  const equal=(a,b)=>a.toLowerCase().replace(/\s+/g,' ')===b.toLowerCase().replace(/\s+/g,' ');
  v.gym=db.list.find(x=>equal(x.gym,v.gym))?.gym||v.gym;
  if(db.list.some(x=>x.id!==editId&&['gym','name','brand','station'].every(k=>equal(x[k],v[k])))){
    $('editorError').textContent='This machine already exists. Use a different station or model.';return;
  }
  v.defaultUni=v.mode==='Unilateral';delete v.mode;delete v.custom;
  const m=db.list.find(x=>x.id===editId)||{id:uuid(),sessions:[]};
  if(!editId)db.list.push(m);
  if(m.profile&&m.profile!==v.profile)for(const s of m.sessions)s.profile??=m.profile;
  if(m.plate!==v.plate||m.profile!==v.profile)m.draftPlates={};
  if(!editId||v.defaultUni!==m.defaultUni)m.uni=v.defaultUni;
  Object.assign(m,v);db.active=m.id;persist();render();$('editor').close();
};
$('remove').onclick=()=>{
  if(!confirm('Delete this machine, its drafts and its local session history?'))return;
  previews.delete(editId);current()?.sessions.forEach(s=>linkMap.delete(s.id));
  db.list=db.list.filter(x=>x.id!==editId);
  db.active=db.list[0]?.id;if(sample()&&!db.list.length)db=local;persist();$('editor').close();render();
};
const draft=m=>{
  m.drafts??={};
  return m.drafts[m.uni]??=emptyRows(m.uni);
};
function showRows(){
  const m=current(),rows=draft(m),scale=db.scale,uni=m.uni;
  const prev=matchingSession(m);
  showTarget(m,persist,showRows,message);
  $('lastMemo').hidden=!prev?.memo;
  $('lastMemo').textContent=prev?.memo?'Last time · '+prev.memo:'';
  $('memo').value=m.draftNotes[uni]||'';
  $('memoBox').open=!!$('memo').value;
  $('last').hidden=!prev;
  $('lastDate').textContent=prev?'Last match · '+fmt(prev.date):'';
  $('repeat').onclick=()=>{
    m.drafts[uni]=repeatRows(rows,prev);
    persist();showRows();message('Filled blank kg and reps.');
  };
  press('one',uni);press('both',!uni);press('rpe',scale==='rpe');press('rir',scale==='rir');
  $('hint').textContent=scale==='rpe'?'Effort from 6 to 10, in half steps':'Reps left, including 0';
  $('logError').textContent='';
  $('effort').textContent=scale.toUpperCase();$('copy').hidden=!uni;
  $('plus').textContent=uni?'＋ Add pair':'＋ Add set';
  $('today').hidden=!hasPlates(m.profile);$('sessionPlate').value=m.draftPlates[uni]||m.plate;
  $('rows').replaceChildren();
  const stride=uni?2:1;
  for(let i=0;i<rows.length;i+=stride){
    const group=document.createElement('div');group.className='chunk';
    rows.slice(i,i+stride).forEach((r,j)=>{
      const line=document.createElement('div');line.className='row';
      const before=prev?.rows.find(a=>a.id===r.id);
      line.innerHTML=`<span class="side ${uni?r.id[0]:''}">${r.id}</span><button type="button" class="previous" title="Use previous weight and reps" ${before?'':'disabled'}>${before?before.kg+' × '+before.reps:'—'}</button>`;
      line.querySelector('button').onclick=()=>{r.kg=before.kg;r.reps=before.reps;persist();showRows()};
      for(const k of ['kg','reps',scale]){
        const input=document.createElement('input');
        input.type='number';input.min=k==='rpe'?6:k==='reps'?1:0;
        input.step=k==='kg'?'any':k==='rpe'?0.5:1;
        if(k==='rpe')input.max=10;
        input.inputMode=['kg','rpe'].includes(k)?'decimal':'numeric';
        input.value=r[k]??'';input.placeholder='–';input.setAttribute('aria-label',r.id+' '+k);
        input.oninput=()=>{r[k]=input.value;persist();$('logError').textContent=''};
        line.append(input);
      }
      if(!j){
        const del=document.createElement('button');del.type='button';del.textContent='×';del.setAttribute('aria-label','Remove '+(uni?'pair ':'set ')+(i/stride+1));
        del.onclick=()=>{
          const filled=rows.slice(i,i+stride).some(row=>['kg','reps','rpe','rir'].some(k=>row[k]!==''&&row[k]!=null));
          if(filled&&!confirm('Remove the entered values for this '+(uni?'pair':'set')+'?'))return;
          rows.splice(i,stride);
          if(!rows.length)rows.push(...emptyRows(uni));
          rows.forEach((row,n)=>row.id=(uni?n%2?'R':'L':'')+(Math.floor(n/stride)+1));
          persist();showRows();
        };
        line.append(del);
      }
      group.append(line);
    });
    $('rows').append(group);
  }
}
$('sessionPlate').onchange=e=>{
  const m=current();
  if(e.target.value===m.plate)delete m.draftPlates[m.uni];
  else m.draftPlates[m.uni]=e.target.value;
  persist();showRows();showComparison();historyView();
};
$('memo').oninput=e=>{const m=current();m.draftNotes[m.uni]=e.target.value;persist()};
for(const k of ['rpe','rir'])$(k).onclick=()=>{db.scale=k;persist();showRows()};
for(const id of ['both','one'])$(id).onclick=()=>{switchMode(current(),id==='one');persist();showRows();historyView();showComparison()};
$('plus').onclick=()=>{
  const m=current(),rows=draft(m);
  rows.push(...emptyRows(m.uni,rows.length/(m.uni?2:1)+1));persist();showRows();
};
for(const [id,side] of [['fromLeft','L'],['fromRight','R']])$(id).onclick=()=>{
  if(!copyAcross(draft(current()),side))return message('No blank kg or reps to fill from that side.');
  if(persist())message('Filled blank '+(side==='L'?'right':'left')+' kg and reps.');
  showRows();$(id).focus({preventScroll:true});
};
$('logger').onsubmit=e=>{
  e.preventDefault();
  const m=current();
  let session;
  try{session=makeSession(m,draft(m),uuid(),new Date().toISOString())}
  catch(err){$('logError').textContent=err.message;return}
  session.setup=settings(m);
  session.profile=m.profile;
  const plan=nextTarget(m);
  if(plan)session.target={plate:plan.plate,rows:plan.rows};
  const uni=m.uni,backup=[m.drafts[uni],m.draftNotes[uni],m.draftPlates[uni]];
  m.sessions.unshift(session);
  delete m.drafts[uni];delete m.draftNotes[uni];delete m.draftPlates[uni];
  if(!persist()){
    m.sessions.shift();[m.drafts[uni],m.draftNotes[uni],m.draftPlates[uni]]=backup;return;
  }
  const latest=render(session.plate).bySession.get(session);
  const highlight=latest.events.length||latest.milestone>1?achievementLabel(latest):'';
  const result=[highlight,resultText(session)].filter(Boolean).join(' · ');
  message(result||(sample()?'Sample saved for this visit.':'Session saved on this device.'));
};
function correctSession(m,s){
  const original=s.rows;
  const inputs=[];
  $('changeName').textContent=m.name+' · '+new Date(s.date).toLocaleString();
  $('changeMemo').value=s.memo||'';
  $('changeError').textContent='';
  $('changeRows').replaceChildren();
  $('changePlateLabel').hidden=!s.plate;
  $('changePlate').innerHTML=options(plates);$('changePlate').value=s.plate||'';
  const all=repeatRows([],s);
  for(const row of all){
    const data=original.find(x=>x.id===row.id)||row;
    const div=document.createElement('div');div.className='changeRow';
    const tag=document.createElement('span');
    tag.className='side '+(s.uni?row.id[0]:'');tag.textContent=row.id;div.append(tag);
    const fields={};
    for(const k of ['kg','reps','rpe','rir']){
      const el=document.createElement('input');el.type='number';el.value=data[k]??'';
      el.min=k==='rpe'?6:k==='reps'?1:0;
      if(k==='rpe')el.max=10;
      el.step=k==='kg'?'any':k==='rpe'?0.5:1;
      el.inputMode=['reps','rir'].includes(k)?'numeric':'decimal';
      el.setAttribute('aria-label','Edit '+row.id+' '+k);el.placeholder='–';
      fields[k]=el;div.append(el);
    }
    inputs.push(()=>({id:row.id,...Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.value]))}));
    $('changeRows').append(div);
  }
  $('change').onsubmit=e=>{
    e.preventDefault();
    let rows;
    try{rows=validate(inputs.map(read=>read()))}catch(err){$('changeError').textContent=err.message;return}
    const oldPlate=s.plate,oldMemo=s.memo;
    s.memo=$('changeMemo').value.trim();
    s.rows=rows;if(s.plate)s.plate=$('changePlate').value;
    if(!persist()){s.rows=original;s.plate=oldPlate;s.memo=oldMemo;return}
    $('correct').close();render($('historyPlate')?.value);openRecord(m.sessions.indexOf(s));message('Local session updated.');
  };
  $('correct').showModal();
}
function openRecord(i){
  const d=$('past').querySelectorAll('details')[i];
  if(!d)return;
  d.open=true;d.scrollIntoView({block:'nearest'});d.querySelector('summary').focus({preventScroll:true});
}
function comparison(s,latest=false){
  const t=matchedReps(s);
  if(!t)return '';
  const caption=t.matched? 'Same load · '+t.matched+' matched '+(t.matched===1?'pair':'pairs'):'No same-load pairs';
  return `<div class="balance"><div><b>${latest?'Latest · ':''}${caption}</b>${t.skipped?'<small>'+t.skipped+' skipped (missing side or different load)</small>':''}</div>
    ${t.matched?'<span class="L">L '+t.left+' reps</span><span class="R">R '+t.right+' reps</span>':''}</div>`;
}
const trophy='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 2v5m-5 2h10M10 19h4"/></svg>';
const sideName=side=>({L:'Left',R:'Right'}[side]||'Bilateral');
const prName=kind=>({reps:'Rep record',load:'Weight record',assistance:'Less assistance'}[kind]);
const milestoneName=n=>n===1?'First session':n+' sessions';
const recordScope=(m,plate)=>[m.uni?'Unilateral':'Bilateral',m.profile,plate].filter(Boolean).join(' · ');
const achievementLabel=({events,milestone})=>{
  const types=new Set(events.map(e=>e.kind));
  if(types.size>1)return 'New records';
  if(types.size)return prName(events[0].kind);
  return milestone?milestoneName(milestone):'';
};

function recordCards(m,records){
  const assisted=m.profile==='Assisted bodyweight';
  return records.tracks.map(({side,top,first})=>{
    const name=side?sideName(side):'Bilateral';
    if(!top)return '<div class="recordCard missing"><small>'+name+'</small><strong>—</strong><small>No sets yet</small></div>';
    const {best,session}=top;
    const load=improvement(first.kg,best.kg,'kg');
    const reps=improvement(top.first.reps,best.reps,'reps');
    const fullDate=new Date(session.date).toLocaleDateString();
    const heading=assisted?'Least assist':'Heaviest set';
    return `<button class="recordCard" data-i="${records.bySession.get(session).index}" title="Open ${esc(fullDate)}">
      <span class="recordHead"><b class="${side}">${name}</b><small>${fmt(session.date)} ›</small></span>
      <small>${heading}</small><strong>${esc(best.kg)} kg × ${esc(best.reps)}</strong>
      ${load?'<span class="gain">'+(assisted?'↓ ':'↑ ')+esc(load)+(assisted?' less assist':' load')+'</span>':''}
      ${reps?'<span class="gain">↑ '+esc(reps)+' reps at '+esc(best.kg)+' kg</span>':''}
      ${!load&&!reps?'<small>Starting point</small>':''}
    </button>`;
  }).join('');
}

function awardDetails(entry){
  const rows=entry.events.map(({side,kind,row,previous})=>{
    const reps=kind==='reps';
    const change=reps?previous.reps+' → '+row.reps+' reps at '+row.kg+' kg':previous.kg+' → '+row.kg+' kg';
    const title=(side?sideName(side)+' · ':'')+prName(kind);
    return '<div><b>'+esc(title)+'</b><small>'+esc(change)+' · '+esc(side?row.id:'Set '+row.id)+'</small></div>';
  });
  if(entry.milestone)rows.push('<div class="visit">'+trophy+' '+milestoneName(entry.milestone)+'</div>');
  return rows.length?'<div class="achievements">'+rows.join('')+'</div>':'';
}

function openMilestones(m,records){
  const modal=$('milestones');
  $('milestoneFor').textContent=[m.gym,m.name,m.brand,m.station,recordScope(m,records.plate)].filter(Boolean).join(' · ');
  const entries=$('milestoneList');
  entries.replaceChildren();
  for(const session of records.sessions){
    const entry=records.bySession.get(session);
    if(!entry.events.length&&!entry.milestone)continue;
    const item=document.createElement('li');
    const date=new Date(session.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    item.innerHTML='<div class="line"><b>'+esc(date)+'</b><button class="text">View session ›</button></div>'+awardDetails(entry);
    const link=item.querySelector('button');
    link.setAttribute('aria-label','View session · '+new Date(session.date).toLocaleString());
    link.onclick=()=>{modal.close();openRecord(entry.index)};
    entries.append(item);
  }
  modal.showModal();modal.scrollTop=0;
}

function historyView(plate){
  const m=current(),records=machineRecords(m,plate),list=records.sessions,sides=m.uni?['L','R']:[''];
  const browse=records.choices.length>1;
  const best=r=>r?esc(r.kg)+' kg × '+esc(r.reps):'—';
  const series=list.slice(0,6).reverse().map(s=>({session:s,date:fmt(s.date),values:chartValues(s,metric,m.profile)}));
  const max=Math.max(1,...series.flatMap(x=>x.values).filter(Number.isFinite));
  const unit=metric==='load'?'kg':'reps';
  $('past').innerHTML=`<div class="line"><h2>Machine history</h2>${list.length?'<button id="showMilestones" class="text">'+trophy+' Milestones ›</button>':''}</div>
    <small class="recordScope">${esc(recordScope(m,browse?null:records.plate))} · ${list.length} ${list.length===1?'session':'sessions'}</small>
    ${browse?'<label class="plateBrowser">Plate history<select id="historyPlate">'+options(records.choices)+'</select></label>':''}
    ${list.length?`<div class="stats">${recordCards(m,records)}</div>
    ${records.tracks.some(t=>t.top&&(t.first.kg!==t.top.best.kg||t.top.first.reps!==t.top.best.reps))?'<small class="caption gainHint">Load changes use the first matching session. Rep gains compare session bests at the same weight.</small>':''}
    ${comparison(list[0],true)}<div class="line chartTop"><div class="seg"><button id="load" aria-pressed="${metric==='load'}">${m.profile==='Assisted bodyweight'?'Min assist':'Peak kg'}</button><button id="reps" aria-pressed="${metric==='reps'}">Total reps</button></div>
    ${m.uni?'<small class="legend"><i></i> Left <i></i> Right</small>':'<small>Bilateral</small>'}</div>
    <div class="graph">${series.map(d=>`<button class="point" data-i="${m.sessions.indexOf(d.session)}" aria-label="Open ${d.date} · ${d.values.map((v,i)=>(sides[i]||'')+' '+(v??'missing')).join(' / ')} ${unit}">
      <small>${d.values.map(v=>v??'–').join(' / ')}</small><span class="bars">${d.values.map((v,i)=>'<i class="'+sides[i]+'" style="height:'+(v==null?0:Math.max(2,80*v/max))+'px"></i>').join('')}</span><small>${d.date}</small></button>`).join('')}</div>
    <small class="caption">Select a date to see the sets. ${m.uni?'A dash means that side was skipped.':''}</small>`:'<p>Save a '+(m.uni?'unilateral':'bilateral')+' set with this setup to start your comparison.</p>'}
    <div class="line sessionHeader"><h3>All sessions</h3><small>${m.sessions.length} saved</small></div>
    ${m.sessions.map((s,i)=>{
      const entry=records.bySession.get(s),badge=achievementLabel(entry);
      return `<details><summary>${fmt(s.date)} · ${s.uni?'Unilateral':'Bilateral'} <span>${s.rows.length} ${s.rows.length===1?'row':'rows'}</span>
      ${badge?'<em class="recordBadge">'+trophy+badge+'</em>':''}
      ${s.plate||s.profile&&s.profile!==m.profile?'<small class="equipmentLabel">'+esc([s.profile||m.profile,s.plate].filter(Boolean).join(' · '))+'</small>':''}</summary>
    ${awardDetails(entry)}
    <small>${esc(new Date(s.date).toLocaleString())} · ${esc([...(s.setup||[]),s.profile,s.plate,s.note].filter(Boolean).join(' · '))}</small>
    ${s.memo?'<p class="memo">'+esc(s.memo)+'</p>':''}
    ${s.target?'<p class="score">'+esc(resultText(s,true))+'</p>':''}
    ${comparison(s)}
    ${s.rows.map(r=>'<p><b>'+esc(r.id)+'</b> &nbsp; '+best(r)+(r.rpe!=null?' · RPE '+esc(r.rpe):'')+(r.rir!=null?' · RIR '+esc(r.rir):'')+'</p>').join('')}
    ${linkMap.has(s.id)?'<p>Linked this visit · '+esc(linkMap.get(s.id).label)+'</p><small>'+esc(linkMap.get(s.id).sets.join(' / '))+'</small>':''}
    <div class="line actions"><button class="outline amend" data-i="${i}">Edit session</button>${sample()?'':'<button class="outline link" data-i="'+i+'">'+(linkMap.has(s.id)?'Unlink Hevy':'Link Hevy exercise')+'</button>'}
    <button class="text danger delete" data-i="${i}">Delete session</button></div></details>`}).join('')}`;
  if(browse){
    $('historyPlate').value=records.plate;
    $('historyPlate').onchange=e=>{
      historyView(e.target.value);
      $('historyPlate').focus({preventScroll:true});
    };
  }
  if($('showMilestones'))$('showMilestones').onclick=()=>openMilestones(m,records);
  const graph=$('past').querySelector('.graph');
  if(graph)graph.scrollLeft=graph.scrollWidth;
  for(const id of ['load','reps'])if($(id))$(id).onclick=()=>{metric=id;historyView(records.plate);$(id).focus({preventScroll:true})};
  for(const b of $('past').querySelectorAll('.point,button.recordCard'))b.onclick=()=>openRecord(+b.dataset.i);
  for(const b of $('past').querySelectorAll('.amend'))b.onclick=()=>correctSession(m,m.sessions[+b.dataset.i]);
  for(const b of $('past').querySelectorAll('.delete'))b.onclick=()=>{
    if(!confirm('Remove this session from the local log?'))return;
    const i=+b.dataset.i,removed=m.sessions.splice(i,1)[0];
    if(!persist()){m.sessions.splice(i,0,removed);return}
    linkMap.delete(removed.id);render(records.plate);
  };
  for(const b of $('past').querySelectorAll('.link'))b.onclick=()=>{
    const s=m.sessions[+b.dataset.i];
    if(linkMap.delete(s.id)){historyView(records.plate);return}
    account(s.id);
  };
  return records;
}
$('privacy').onclick=()=>{
  $('sampleInfo').hidden=!sample();
  $('clear').hidden=$('export').hidden=sample();
  $('data').showModal();
};
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(local,null,2)],{type:'application/json'}));a.download='machine-memory.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('clear').onclick=()=>{
  if(confirm('Permanently erase this browser’s local log, including all machines and drafts?')){
    try{localStorage.removeItem(key)}
    catch{alert('Could not clear this browser’s log. Check site storage access.');return}
    hevyHistory.close(true);local=blank();db=local;delete dashboardView.setup;linkMap.clear();previews.clear();$('data').close();render();
  }
};
function openHistory(){
  if($('hevy').open)$('hevy').close();
  if(dashboardOpen)clearDashboard();
  historyOpen=true;
  for(const id of ['sidebar','live','welcome','dashboard'])$(id).hidden=true;
  document.querySelector('main').classList.add('empty');
  $('backToLocal').textContent=dashboardOpen?'‹ Local dashboard':current()?'‹ Machine log':'‹ Machine Memory';
  hevyHistory.open(db.list,sample());
}
async function requestHistory(){
  if(sample())return openHistory();
  try{
    const state=await status();
    if(sample())return;
    if(state.connected)openHistory();
    else account();
  }catch(e){message(e.message)}
}
$('historyNav').onclick=$('historyWelcome').onclick=requestHistory;
$('backToLocal').onclick=()=>{render(undefined,dashboardOpen);window.scrollTo(0,0)};

async function api(path,data,signal){
  const r=await fetch('/api/'+path,{signal,method:data?'POST':'GET',headers:{'X-Machine-Memory':'1','Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
  const json=await r.json();
  if(!r.ok){if(r.status===401&&!signal?.aborted)dropLinks();throw Error(json.error||'Hevy request failed.')}
  return json;
}
function dropLinks(){
  if(!sample()){
    hevyHistory.close(true);
    if(historyOpen){
      historyOpen=false;render(undefined,dashboardOpen);
      message('Your Hevy session ended. Reconnect to view history.');
    }
  }
  linkMap.clear();previews.clear();showComparison();$('connect').textContent='Connect Hevy';$('connect').title='';
  if(current()&&!dashboardOpen&&!historyOpen)historyView($('historyPlate')?.value);
}
const box=$('account');
async function status(){
  const s=await api('status');
  if(s.connected){$('connect').textContent='Hevy connected';$('connect').title=s.name||'View Hevy history'}
  else dropLinks();
  return s;
}
async function account(target,reconfigure=false,reason=''){
  const dlg=$('hevy');
  if(!dlg.open)dlg.showModal();
  box.textContent='Checking Hevy…';
  try{
    const s=await status();
    if(!dlg.open)return;
    if(!s.connected){
      if(reconfigure)s.configured=false;
      box.innerHTML=`<p>Open your gym dashboard with read-only access to Hevy. You can also compare a workout with a local machine. Your Hevy log stays unchanged.</p>
      <p class="small">The local server keeps credentials in memory for up to eight hours. Previews and matches clear on page reload. Only your browser, this local server and Hevy handle the connection.</p>
      <form id="authorize" autocomplete="off">
      ${s.configured?'':'<p>Register Machine Memory under <a href="https://developers.hevy.com/apps" target="_blank" rel="noopener noreferrer">Hevy OAuth apps</a>. Select <b>read-workout</b> and use this exact redirect URI.</p><code>'+esc(s.callback)+'</code><label>Client ID<input id="client" required autocomplete="off"></label><label>Client secret<input id="secret" type="password" required autocomplete="new-password"></label>'}
      <p role="alert" id="authErr"></p><button class="primary full">Continue to Hevy</button></form>${s.configured?'<button class="text full" id="replaceKeys">Change OAuth credentials</button>':''}`;
      $('authErr').textContent=reason;
      if($('replaceKeys'))$('replaceKeys').onclick=()=>account(target,true,reason);
      $('authorize').onsubmit=async e=>{
        e.preventDefault();
        const body=s.configured?{}:{id:$('client').value,secret:$('secret').value};
        if($('secret'))$('secret').value='';
        try{const r=await api('connect',body);location.assign(r.url)}catch(err){$('authErr').textContent=err.message}
      };
      return;
    }
    const m=dashboardOpen||historyOpen?null:current(), session=m?.sessions.find(x=>x.id===target);
    const forMachine=m && !session;
    box.innerHTML=`<div class="line"><b>${esc(s.name||'Hevy')} · Read only</b><button class="text" id="disconnect">Disconnect</button></div>
    ${!session&&!historyOpen?'<button class="primary full" id="openHistory">View Hevy dashboard</button>':''}
    <p>${session?'Choose an exercise to link to '+esc(m.name)+' · '+esc(new Date(session.date).toLocaleString())+'.':forMachine?'Compare an exercise with '+esc(m.name)+' at '+esc(m.gym)+'.':dashboardOpen||historyOpen?'Choose a workout to inspect its sets. Open a machine log to compare exercises.':'Choose a workout to inspect its sets. Add a machine to compare exercises.'} Hevy data stays here for this visit.</p>
    <label for="query">Search this page</label><input type="search" id="query" autocomplete="off" placeholder="Exercise or workout name">
    <div class="line results"><small role="status" id="total"></small><button class="text" id="reload">Refresh workouts</button></div>
    <div id="workouts"></div><div class="line" id="pages"></div>`;
    if($('openHistory'))$('openHistory').onclick=openHistory;
    $('disconnect').onclick=async()=>{
      try{await api('disconnect',{});dropLinks();box.replaceChildren();dlg.close();message('Disconnected. You can also revoke access in Hevy.')}
      catch(e){$('total').textContent=e.message}
    };
    const root=$('workouts'),nav=$('pages'),search=$('query'),summary=$('total'),reload=$('reload');
    let page=1,loaded=null,requestId=0;
    function display(){
      if(!loaded||!root.isConnected)return;
      const filtered=filterWorkouts(loaded.workouts,search.value);
      root.replaceChildren();nav.replaceChildren();
      summary.textContent='Page '+page+' of '+Math.max(1,loaded.pages)+' · '+filtered.length+' workouts';
      if(!filtered.length){
        root.textContent=search.value.trim()?'No matches on this page. ':'No workouts found.';
        if(search.value.trim()){
          const reset=document.createElement('button');reset.textContent='Clear search';reset.className='text';
          reset.onclick=()=>{search.value='';display();search.focus()};root.append(reset);
        }
      }
      for(const w of filtered){
        const d=document.createElement('details');
        const date=new Date(w.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
        d.innerHTML='<summary>'+esc(w.title||'Workout')+' · '+esc(date)+'<small>'+w.exercises.length+' exercises</small></summary>';
        d.open=!!search.value.trim()&&filtered.length<=3;
        for(const ex of w.exercises){
          const block=document.createElement('div');block.className='exercise';
          const label=[ex.title,w.title,date].filter(Boolean).join(' · ');
          const sets=ex.sets.map(describeSet).filter(Boolean);
          block.innerHTML='<b>'+esc(ex.title||'Exercise')+'</b><small>'+esc(sets.join(' / ')||'No supported set details')+'</small>';
          if(m&&sets.length){
            const btn=document.createElement('button');btn.className='outline';
            btn.disabled=!!session&&[...linkMap.values()].some(l=>l.key===ex.key);
            btn.textContent=btn.disabled?'Already linked':session?'Link this exercise':'Compare on machine';
            btn.onclick=()=>{
              if(session){
                linkMap.set(target,{key:ex.key,label,sets});historyView($('historyPlate')?.value);
                $('past').querySelectorAll('details')[m.sessions.indexOf(session)].open=true;
              }else{
                previews.set(m.id,{label,sets});showComparison();
              }
              dlg.close();
              if(!session)$('compare').scrollIntoView({block:'center'});
              message(session?'Linked for this visit.':'Showing a temporary comparison.');
            };
            block.append(btn);
          }
          d.append(block);
        }
        root.append(d);
      }
      for(const n of [page-1,page+1])if(n>0&&n<=loaded.pages){
        const b=document.createElement('button');b.className='outline';b.textContent=n<page?'Newer':'Older';b.onclick=()=>show(n);nav.append(b);
      }
    }
    async function show(next){
      const id=++requestId;
      loaded=null;reload.disabled=true;nav.replaceChildren();root.replaceChildren();summary.textContent='Loading workouts…';
      try{
        const data=await api('workouts?page='+next);
        if(!root.isConnected||id!==requestId)return;
        loaded=data;page=next;display();
      }catch(err){if(id===requestId)summary.textContent=err.message}
      finally{if(id===requestId)reload.disabled=false}
    }
    search.oninput=display;reload.onclick=()=>show(page);show(1);
  }catch(e){if(dlg.open)box.textContent=e.message}
}
$('hevy').onclose=()=>box.replaceChildren();
$('connect').onclick=()=>account();
if(current())activateMachine(current());
render();
const auth=new URLSearchParams(location.search).get('auth');
if(auth){
  history.replaceState(null,'','/');
  if(auth==='connected')requestHistory();
  else if(auth==='cancelled')message('Connection cancelled.');
  else{
    const reasons={
      invalid:'Sign-in expired. Start again in this browser tab.',
      expired:'Hevy declined this one-time authorization code. Start a fresh sign-in.',
      credentials:'Hevy rejected the client credentials. Check the client ID and current secret for this app.',
      rejected:'Hevy declined the token request. Check the app registration and try again.',
      busy:'Hevy is rate limiting requests. Wait a minute before trying again.',
      unavailable:'Hevy is temporarily unavailable. Please try again later.',
      response:'Hevy returned an incomplete sign-in response. Please reconnect.',
      network:'The local server could not reach Hevy during sign-in. Check your connection and retry.'
    };
    const reason=Object.hasOwn(reasons,auth)?reasons[auth]:'Hevy sign-in could not finish. Check your client credentials and try again.';
    account(undefined,auth==='credentials',reason);
  }
}else status().catch(()=>message('Hevy connection unavailable.'));

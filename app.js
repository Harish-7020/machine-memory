import {profiles,brands,plates,hasPlates,emptyRows,validate,record,samples,filterWorkouts,describeSet} from './core.mjs';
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
const sample=()=>db===demo;
const current=()=>db.list.find(m=>m.id===db.active);
const linkMap=new Map(),previews=new Map();
function showComparison(){
  const panel=$('compare'),m=current(),view=previews.get(m?.id);
  panel.hidden=sample()||!m;
  panel.replaceChildren();
  if(panel.hidden)return;
  const last=m.sessions.find(s=>s.uni===m.uni);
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
  return `<svg viewBox="0 0 245 200" aria-hidden="true" fill="none" stroke="#8ba699" stroke-width="1.3">
  <g transform="rotate(-15 130 100)" opacity=".52">${plate?
  [103,127,151].map((x,i)=>`<g transform="translate(${x} 108)"><ellipse rx="54" ry="84" fill="#213e33"/><ellipse rx="45" ry="71"/><ellipse rx="19" ry="30"/><ellipse rx="8" ry="13" stroke="#cdf877" stroke-width="3"/></g>`).join(''):
  '<path d="M83 -30V200 M95 -30V200 M165 -30V200 M177 -30V200"/>'+Array.from({length:8},(_,i)=>`<g transform="translate(0 ${i*23+14})"><rect x="52" width="155" height="19" rx="5" fill="#213e33"/><circle cx="129" cy="9" r="4" fill="${i===3?'#cdf877':'none'}"/>${i===3?'<path stroke="#cdf877" stroke-width="6" stroke-linecap="round" d="M129 9l-15 8h-25"/>':''}</g>`).join('')}
</g></svg>`;
}
$('welcome').insertAdjacentHTML('afterbegin',illustration(true));
function render(){
  const m=current(),gyms=[...new Set(db.list.map(x=>x.gym))];
  $('welcome').hidden=!!m;$('live').hidden=!m;$('demo').hidden=!sample();
  $('gymFilter').innerHTML=options(gyms.length?gyms:['No gyms yet']);
  $('gymFilter').disabled=!gyms.length;
  $('examples').hidden=sample()||!m;
  $('machines').innerHTML='';showComparison();
  $('connect').hidden=sample();$('connect').disabled=sample();$('connect').title=sample()?'Exit the sample workspace to connect.':'';
  if(!m){$('hero').replaceChildren();$('rows').replaceChildren();$('past').replaceChildren();return;}
  $('gymFilter').value=m.gym;
  db.list.filter(x=>x.gym===m.gym).forEach(x=>{
    const button=document.createElement('button');
    button.setAttribute('aria-pressed',String(m===x));
    button.innerHTML=`<span class="badge">${esc(x.name.slice(0,2).toUpperCase())}</span><b>${esc(x.name)}<small>${esc([x.brand,x.station].filter(Boolean).join(' · '))}</small></b>`;
    button.onclick=()=>select(x.id);$('machines').append(button);
    if(x===m&&window.innerWidth<831)$('machines').scrollLeft=button.offsetLeft-$('machines').offsetLeft;
  });
  $('hero').innerHTML=illustration(hasPlates(m.profile))+`
    <div class="line"><span class="eyebrow">${esc([m.gym,m.station].filter(Boolean).join(' / '))}</span><button id="edit">Edit setup</button></div>
    <h1>${esc(m.name)}</h1><p>${esc([m.brand,m.profile,m.plate].filter(Boolean).join(' · '))}</p>
    <div class="chips">${settings(m).map(v=>'<span>'+esc(v)+'</span>').join('')}</div>
    ${m.note?'<p class="notes">'+esc(m.note)+'</p>':''}`;
  $('edit').onclick=()=>editor(m);
  showRows();historyView();
}
function select(id){db.active=id;persist();render()}
$('gymFilter').onchange=e=>select(db.list.find(m=>m.gym===e.target.value).id);
$('try').onclick=$('examples').onclick=()=>{db=demo;render()};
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
  $('remove').hidden=!m;
  f('gym').value=current()?.gym||'';
  if(m){
    for(const k of ['gym','name','station','profile','seat','back','pad','note'])f(k).value=m[k]||'';
    f('brand').value=brands.includes(m.brand)?m.brand:'Other';
    if(f('brand').value==='Other')f('custom').value=m.brand;
    f('plate').value=m.plate||plates[0];
    f('mode').value=m.uni?'Unilateral':'Bilateral';
  }
  dependencies();$('editor').showModal();
}
for(const id of ['add','first','newMachine'])$(id).onclick=()=>editor();
form.onsubmit=e=>{
  e.preventDefault();
  const v=Object.fromEntries([...new FormData(form)].map(([k,value])=>[k,value.trim()]));
  if(v.brand==='Other')v.brand=v.custom;
  if(!v.gym||!v.name||!v.brand){$('editorError').textContent='Enter a gym, machine and brand.';return}
  if(!hasPlates(v.profile))v.plate='';
  const equal=(a,b)=>a.toLowerCase()===b.toLowerCase();
  if(db.list.some(x=>x.id!==editId&&['gym','name','brand','station'].every(k=>equal(x[k],v[k])))){
    $('editorError').textContent='This machine already exists. Use a different station or model.';return;
  }
  v.uni=v.mode==='Unilateral';delete v.mode;delete v.custom;
  const m=db.list.find(x=>x.id===editId)||{id:uuid(),sessions:[]};
  if(!editId)db.list.push(m);
  if(m.plate!==v.plate)delete m.today;
  Object.assign(m,v);select(m.id);$('editor').close();
};
$('remove').onclick=()=>{
  if(!confirm('Delete this machine, its drafts and its local session history?'))return;
  previews.delete(editId);current()?.sessions.forEach(s=>linkMap.delete(s.id));
  db.list=db.list.filter(x=>x.id!==editId);
  db.active=db.list[0]?.id;persist();$('editor').close();render();
};
const draft=m=>{
  m.drafts??={};
  return m.drafts[m.uni]??=emptyRows(m.uni);
};
function showRows(){
  const m=current(),rows=draft(m),scale=db.scale,uni=m.uni;
  const prev=m.sessions.find(s=>s.uni===uni);
  press('one',uni);press('both',!uni);press('rpe',scale==='rpe');press('rir',scale==='rir');
  $('hint').textContent=scale==='rpe'?'Effort from 6 to 10, in half steps':'Reps left, including 0';
  $('logError').textContent='';
  $('effort').textContent=scale.toUpperCase();$('copy').hidden=!uni;
  $('plus').textContent=uni?'＋ Add pair':'＋ Add set';
  $('today').hidden=!hasPlates(m.profile);$('sessionPlate').value=m.today||m.plate;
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
$('sessionPlate').onchange=e=>{current().today=e.target.value;persist()};
for(const k of ['rpe','rir'])$(k).onclick=()=>{db.scale=k;persist();showRows()};
for(const id of ['both','one'])$(id).onclick=()=>{current().uni=id==='one';persist();showRows();historyView()};
$('plus').onclick=()=>{
  const m=current(),rows=draft(m);
  rows.push(...emptyRows(m.uni,rows.length/(m.uni?2:1)+1));persist();showRows();
};
$('copy').onclick=()=>{
  const rows=draft(current());
  for(let i=0;i<rows.length;i+=2)for(const k of ['kg','reps','rpe','rir']){
    if(rows[i+1][k]==='')rows[i+1][k]=rows[i][k];
  }
  persist();showRows();message('Filled blank right-side values.');
};
$('logger').onsubmit=e=>{
  e.preventDefault();
  const m=current();
  let rows;
  try{rows=validate(draft(m))}catch(err){$('logError').textContent=err.message;return}
  m.sessions.unshift({id:uuid(),date:new Date().toISOString(),uni:m.uni,rows,plate:m.today||m.plate,setup:settings(m),note:m.note});
  delete m.drafts[m.uni];delete m.today;
  if(persist())message(sample()?'Sample saved for this visit.':'Session saved on this device.');
  render();
};
function historyView(){
  const m=current(),list=m.sessions.filter(s=>s.uni===m.uni),sides=m.uni?['L','R']:[''];
  const best=r=>r?r.kg+' kg × '+r.reps:'—';
  const series=list.slice(0,6).reverse().map(s=>({date:fmt(s.date),values:sides.map(side=>record([s],side)?.kg)}));
  const max=Math.max(1,...series.flatMap(x=>x.values).filter(Number.isFinite));
  $('past').innerHTML=`<div class="line"><h2>Machine history</h2><small>${m.sessions.length} saved</small></div>
    ${list.length?`<div class="stats">${sides.map(side=>'<div><small>'+({L:'Left · ',R:'Right · '}[side]||'')+'Heaviest set</small><strong>'+best(record(list,side))+'</strong></div>').join('')}</div>
    <div class="small">Peak load in kg ${m.uni?'· Blue left, orange right':'· Bilateral'}</div>
    <div class="graph">${series.map(d=>'<div class="point"><small>'+d.values.map(v=>v??'–').join(' / ')+'</small><div class="bars">'+d.values.map((v,i)=>'<i class="'+sides[i]+'" style="height:'+(v==null?0:Math.max(2,66*v/max))+'px"></i>').join('')+'</div><small>'+d.date+'</small></div>').join('')}</div>`:'<p>Save a '+(m.uni?'unilateral':'bilateral')+' set to start your comparison.</p>'}
    ${m.sessions.map((s,i)=>`<details><summary>${fmt(s.date)} · ${s.uni?'Unilateral':'Bilateral'} <span>${s.rows.length} rows</span></summary>
    <small>${esc(new Date(s.date).toLocaleString())} · ${esc([...(s.setup||[]),s.plate,s.note].filter(Boolean).join(' · '))}</small>
    ${s.rows.map(r=>'<p><b>'+esc(r.id)+'</b> &nbsp; '+best(r)+(r.rpe!=null?' · RPE '+r.rpe:'')+(r.rir!=null?' · RIR '+r.rir:'')+'</p>').join('')}
    ${linkMap.has(s.id)?'<p>Linked this visit · '+esc(linkMap.get(s.id).label)+'</p><small>'+esc(linkMap.get(s.id).sets.join(' / '))+'</small>':''}
    <div class="line">${sample()?'':'<button class="outline link" data-i="'+i+'">'+(linkMap.has(s.id)?'Unlink Hevy':'Link Hevy exercise')+'</button>'}
    <button class="text danger delete" data-i="${i}">Delete session</button></div></details>`).join('')}`;
  for(const b of $('past').querySelectorAll('.delete'))b.onclick=()=>{
    if(!confirm('Remove this session from the local log?'))return;
    const removed=m.sessions.splice(+b.dataset.i,1)[0];linkMap.delete(removed.id);persist();render();
  };
  for(const b of $('past').querySelectorAll('.link'))b.onclick=()=>{
    const s=m.sessions[+b.dataset.i];
    if(linkMap.delete(s.id)){historyView();return}
    account(s.id);
  };
}
$('privacy').onclick=()=>$('data').showModal();
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(local,null,2)],{type:'application/json'}));a.download='machine-memory.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('clear').onclick=()=>{
  if(confirm('Permanently erase this browser’s local log, including all machines and drafts?')){
    local=blank();db=local;linkMap.clear();previews.clear();persist();$('data').close();render();
  }
};
async function api(path,data){
  const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'X-Machine-Memory':'1','Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
  const json=await r.json();
  if(!r.ok){if(r.status===401)dropLinks();throw Error(json.error||'Hevy request failed.')}
  return json;
}
function dropLinks(){
  linkMap.clear();previews.clear();showComparison();$('connect').textContent='Connect Hevy';
  if(current())historyView();
}
const box=$('account');
async function status(){
  const s=await api('status');
  if(s.connected)$('connect').textContent='Hevy · '+(s.name||'Connected');
  else dropLinks();
  return s;
}
async function account(target,reconfigure=false){
  const dlg=$('hevy');
  if(!dlg.open)dlg.showModal();
  box.textContent='Checking Hevy…';
  try{
    const s=await status();
    if(!dlg.open)return;
    if(!s.connected){
      if(reconfigure)s.configured=false;
      box.innerHTML=`<p>Connect to read recent workouts and match an exercise to a saved session. Your Hevy log stays unchanged.</p>
      <p class="small">The local server keeps credentials in memory for up to eight hours. Previews and matches clear on page reload. Only your browser, this local server and Hevy handle the connection.</p>
      <form id="authorize" autocomplete="off">
      ${s.configured?'':'<p>Register Machine Memory under <a href="https://developers.hevy.com/apps" target="_blank" rel="noopener noreferrer">Hevy OAuth apps</a>. Select <b>read-workout</b> and use this exact redirect URI.</p><code>'+esc(s.callback)+'</code><label>Client ID<input id="client" required autocomplete="off"></label><label>Client secret<input id="secret" type="password" required autocomplete="new-password"></label>'}
      <p role="alert" id="authErr"></p><button class="primary full">Continue to Hevy</button></form>${s.configured?'<button class="text full" id="replaceKeys">Change OAuth credentials</button>':''}`;
      if($('replaceKeys'))$('replaceKeys').onclick=()=>account(target,true);
      $('authorize').onsubmit=async e=>{
        e.preventDefault();
        const body=s.configured?{}:{id:$('client').value,secret:$('secret').value};
        if($('secret'))$('secret').value='';
        try{const r=await api('connect',body);location.assign(r.url)}catch(err){$('authErr').textContent=err.message}
      };
      return;
    }
    const m=current(), session=m?.sessions.find(x=>x.id===target);
    const forMachine=m && !session;
    box.innerHTML=`<div class="line"><b>${esc(s.name||'Hevy')} · Read only</b><button class="text" id="disconnect">Disconnect</button></div>
    <p>${session?'Choose an exercise to link to '+esc(m.name)+' · '+esc(new Date(session.date).toLocaleString())+'.':forMachine?'Compare an exercise with '+esc(m.name)+' at '+esc(m.gym)+'.':'Choose a workout to inspect its sets. Add a machine to compare exercises.'} Hevy data stays here for this visit.</p>
    <label for="query">Search this page</label><input type="search" id="query" autocomplete="off" placeholder="Exercise or workout name">
    <div class="line results"><small role="status" id="total"></small><button class="text" id="reload">Refresh workouts</button></div>
    <div id="workouts"></div><div class="line" id="pages"></div>`;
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
      if(!filtered.length)root.textContent=search.value.trim()?'No matches on this page. Try another page or clear the search.':'No workouts found.';
      for(const w of filtered){
        const d=document.createElement('details');
        const date=new Date(w.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
        d.innerHTML='<summary>'+esc(w.title||'Workout')+' · '+esc(date)+'<small>'+w.exercises.length+' exercises</small></summary>';
        d.open=!!search.value.trim()&&filtered.length<=3;
        for(const ex of w.exercises){
          const block=document.createElement('div');block.className='exercise';
          const label=[ex.title,w.title,date].filter(Boolean).join(' · ');
          const sets=ex.sets.map(describeSet).filter(Boolean);
          block.innerHTML='<b>'+esc(ex.title||'Exercise')+'</b><small>'+esc(sets.join(' / ')||'No weight, rep or RPE values')+'</small>';
          if(m&&sets.length){
            const btn=document.createElement('button');btn.className='outline';
            btn.disabled=!!session&&[...linkMap.values()].some(l=>l.key===ex.key);
            btn.textContent=btn.disabled?'Already linked':session?'Link this exercise':'Compare on machine';
            btn.onclick=()=>{
              if(session){
                linkMap.set(target,{key:ex.key,label,sets});historyView();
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
render();
const auth=new URLSearchParams(location.search).get('auth');
if(auth){
  history.replaceState(null,'','/');
  if(auth==='connected')account();
  else message(({invalid:'Sign-in expired. Please try again.',cancelled:'Connection cancelled.',failed:'Sign-in failed. Check the app credentials and callback.'})[auth]||'Retry sign-in.');
}else status().catch(()=>message('Hevy connection unavailable.'));

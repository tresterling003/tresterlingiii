'use strict';
const KEY='seenit.v1', $=s=>document.querySelector(s);
const TABS={watching:['Now Watching','Watching'],want:['Want to Watch','Want'],watched:['Seen It','Watched']};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const nice=d=>{const x=new Date(d+'T12:00:00');return isNaN(x)?'':x.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})};
const norm=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^\p{L}\p{N}]+/gu,'');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const plural=(n,w)=>n+' '+w+(n===1?'':'s');

/* ---------- saved list ---------- */
let items=[], ui={tab:'watching',sort:'recent',kind:''}, sel=null, term='';
function clean(x){ // accept only well-formed entries (also used for backup files)
  if(!x||typeof x!=='object'||typeof x.title!=='string'||!x.title.trim())return null;
  const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
  const o={id:str(x.id,40)||uid(),type:x.type==='show'?'show':'movie',title:x.title.trim().slice(0,200),year:/^\d{4}$/.test(x.year)?String(x.year):'',
    poster:/^https:\/\//.test(x.poster)?str(x.poster,500):'',about:str(x.about,900),status:TABS[x.status]?x.status:'want',
    rating:Math.min(5,Math.max(0,Math.round((+x.rating||0)*2)/2)),notes:str(x.notes,5000),watchedOn:/^\d{4}-\d\d-\d\d$/.test(x.watchedOn)?x.watchedOn:'',
    added:+x.added||Date.now(),updated:+x.updated||Date.now(),tvmaze:+x.tvmaze||0,wiki:+x.wiki||0,seen:{},eps:[],epsAt:+x.epsAt||0,markAll:!!x.markAll,tried:!!x.tried};
  if(Array.isArray(x.eps))o.eps=x.eps.filter(e=>Array.isArray(e)&&+e[0]>=0&&+e[1]>0).slice(0,5000).map(e=>[+e[0],+e[1],str(e[2],200),str(e[3],10)]);
  if(x.seen&&typeof x.seen==='object')for(const k of Object.keys(x.seen))if(/^\d+x\d+$/.test(k))o.seen[k]=1;
  return o;
}
function load(){
  const raw=localStorage.getItem(KEY); if(!raw)return;
  try{const d=JSON.parse(raw);items=(d.items||[]).map(clean).filter(Boolean);Object.assign(ui,d.ui);if(!TABS[ui.tab])ui.tab='watching';}
  catch{localStorage.setItem(KEY+'.damaged',raw);toast("Your saved list couldn't be read. A copy was kept.");}
}
function save(){
  try{localStorage.setItem(KEY,JSON.stringify({items,ui}));return true}
  catch{toast('Not saved: this phone is out of space for the list. Save a backup from More.');return false}
}
addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){try{items=JSON.parse(e.newValue).items.map(clean).filter(Boolean)}catch{return}draw(true)}});
const get=id=>items.find(i=>i.id===id);
const touch=i=>{i.updated=Date.now();save()};

/* ---------- episodes ---------- */
const k=e=>e[0]+'x'+e[1];
const aired=i=>{const t=today();return i.eps.filter(e=>!i.tvmaze||(e[3]&&e[3]<=t))};
const nextEp=i=>aired(i).find(e=>!i.seen[k(e)]);
const left=i=>aired(i).filter(e=>!i.seen[k(e)]).length;
function setStatus(i,s){
  i.status=s;
  if(s==='watched'){if(!i.watchedOn)i.watchedOn=today();if(i.type==='show'){if(i.eps.length)aired(i).forEach(e=>i.seen[k(e)]=1);else i.markAll=true}}
  else i.markAll=false;
  touch(i);
}
async function api(url,ms=12000){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}
}
const busy=new Set(), failed=new Set();
async function loadEps(i){
  if(!i.tvmaze||busy.has(i.id))return; busy.add(i.id);failed.delete(i.id);
  try{
    const d=await api('https://api.tvmaze.com/shows/'+i.tvmaze+'/episodes'), it=get(i.id); if(!it)return;
    it.eps=d.filter(e=>e.number).map(e=>[e.season,e.number,String(e.name||'').slice(0,200),e.airdate||'']); it.epsAt=Date.now();
    if(it.markAll){aired(it).forEach(e=>it.seen[k(e)]=1);it.markAll=false}
    save();
  }catch{failed.add(i.id)}finally{busy.delete(i.id);draw(true)}
}
function finishIfDone(i,before){
  if(i.eps.length&&!left(i)&&i.status!=='watched'){
    const future=i.eps.length>aired(i).length; if(future){toast("You're all caught up on "+i.title);return}
    i.status='watched';if(!i.watchedOn)i.watchedOn=today();touch(i);
    toast('Finished '+i.title+'. Moved to Watched.',()=>{Object.assign(i,before);touch(i);draw()});
  }
}
function snap(i){return{status:i.status,watchedOn:i.watchedOn,seen:{...i.seen}}}
function mark(i,eps,on){
  const b=snap(i); eps.forEach(e=>{if(on)i.seen[k(e)]=1;else delete i.seen[k(e)]});
  if(on&&i.status==='want')i.status='watching'; touch(i); if(on)finishIfDone(i,b); return b;
}

/* ---------- lookup ---------- */
const strip=h=>{const d=new DOMParser().parseFromString(h||'','text/html');return d.body.textContent.trim()};
async function findShows(q){
  const d=await api('https://api.tvmaze.com/search/shows?q='+encodeURIComponent(q));
  return d.map(({show:s})=>({type:'show',title:s.name,year:(s.premiered||'').slice(0,4),poster:(s.image?.medium||'').replace(/^http:/,'https:'),about:strip(s.summary).slice(0,900),tvmaze:s.id,by:(s.network||s.webChannel)?.name||''}));
}
const NOTFILM=/film (series|director|producer|actor|actress|festival|score|studio|production|franchise|critic|editor|character)|soundtrack|filmmaker|list of|topics referred|fictional character/i;
async function findMovies(q){
  const p=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrlimit:'20',gsrsearch:q+' film',prop:'pageimages|description|extracts',piprop:'thumbnail',pithumbsize:'330',pilimit:'20',pilicense:'any',exintro:'1',explaintext:'1',exsentences:'2',exlimit:'20'});
  const d=await api('https://en.wikipedia.org/w/api.php?'+p);
  const out=(d.query?.pages||[]).sort((a,b)=>a.index-b.index).filter(x=>/\b(film|movie)\b/i.test(x.description||'')&&!NOTFILM.test(x.description)&&!/^List of/.test(x.title))
    .map(x=>({type:'movie',title:x.title.replace(/ \([^)]*(film|movie)[^)]*\)$/i,''),year:(x.description.match(/\b(19|20)\d\d\b/)||x.title.match(/\b(19|20)\d\d\b/)||(x.extract||'').match(/\b(19|20)\d\d\b/)||[''])[0],poster:x.thumbnail?.source||'',about:(x.extract||'').slice(0,900),wiki:x.pageid,by:(x.description.match(/ by (.+)$/)||[])[1]||''}));
  const n=norm(q); return out.map((x,i)=>[x,norm(x.title)===n?0:norm(x.title).startsWith(n)?1:norm(x.title).includes(n)?2:3,i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(x=>x[0]);
}
const dupe=r=>items.find(i=>(r.tvmaze&&i.tvmaze===r.tvmaze)||(r.wiki&&i.wiki===r.wiki)||(i.type===r.type&&norm(i.title)===norm(r.title)&&(!i.year||!r.year||i.year===r.year)));
function add(r,status){
  const i=clean({...r,id:uid(),status,added:Date.now(),updated:Date.now(),watchedOn:status==='watched'&&!r.bulk?today():'',markAll:status==='watched'&&r.type==='show'});
  items.push(i);save();if(i.tvmaze)loadEps(i);return i;
}
let filling=false;
async function fillPosters(){ // after pasting a list: quietly look up exact matches
  if(filling)return;filling=true;
  for(const id of items.filter(i=>!i.tried&&!i.poster&&!i.tvmaze&&!i.wiki&&!i.eps.length).map(i=>i.id)){
    const i=get(id);if(!i)continue;
    try{
      const r=(await(i.type==='show'?findShows:findMovies)(i.title)).filter(x=>norm(x.title)===norm(i.title));
      const m=i.year?r.find(x=>x.year===i.year):r[0], it=get(id);
      if(it)it.tried=true;
      if(m&&it&&!it.eps.length){it.poster=it.poster||m.poster;it.year=it.year||m.year;it.about=it.about||m.about;it.tvmaze=m.tvmaze||0;it.wiki=m.wiki||0;if(it.status==='watched'&&it.type==='show')it.markAll=true;save();draw(true);if(it.tvmaze)await loadEps(it)}else save();
    }catch{break}
    await new Promise(r=>setTimeout(r,1200));
  }
  filling=false;
}

/* ---------- drawing ---------- */
const HUES=['#7a2e3a','#2f5d62','#5b3f7a','#8a5a1c','#2c5a94','#43662e'];
const poster=(i,big)=>`<div class="poster ${big?'big':''}" style="--c:${HUES[[...i.title].reduce((a,c)=>a+c.codePointAt(0),0)%6]}"><span class="gothic" aria-hidden="true">${esc(i.title.slice(0,40))}</span>${i.poster?`<img src="${esc(i.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}</div>`;
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove()},true);
const starText=r=>'★'.repeat(Math.floor(r))+(r%1?'½':'');
const kindOf=i=>[i.type==='show'?'Show':'Movie',i.year].filter(Boolean).join(', ');
const ICON={watching:'<path d="M3 5h18v12H3zM8 21h8M10 8.5v5l4.5-2.5z"/>',want:'<path d="M6 3h12v18l-6-4.5L6 21z"/>',watched:'<path d="M4 12.5l5.5 5.5L20 7"/>',add:'<path d="M12 5v14M5 12h14"/>',more:'<path d="M4 7h16M4 12h16M4 17h16"/>'};
const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
function drawNav(){
  const b=t=>`<button data-act="tab" data-id="${t}" ${ui.tab===t?'aria-current="page"':''}>${svg(t)}${TABS[t][1]}</button>`;
  $('#nav').innerHTML=b('watching')+b('want')+`<button class="add" data-act="add" aria-label="Add a movie or show">${svg('add')}</button>`+b('watched')+`<button data-act="more">${svg('more')}More</button>`;
}
function shown(){
  const t=norm(term);
  const l=items.filter(i=>(t?norm(i.title).includes(t)||norm(i.notes).includes(t):i.status===ui.tab)&&(!ui.kind||i.type===ui.kind));
  const by={title:(a,b)=>a.title.replace(/^(the|a|an) /i,'').localeCompare(b.title.replace(/^(the|a|an) /i,''),undefined,{numeric:true}),rating:(a,b)=>b.rating-a.rating||b.updated-a.updated,
    recent:(a,b)=>ui.tab==='watched'&&!t?(b.watchedOn||'').localeCompare(a.watchedOn||'')||b.added-a.added:ui.tab==='watching'?b.updated-a.updated:b.added-a.added};
  return l.sort(by[ui.sort]||by.recent);
}
function sub(i){
  if(term)return kindOf(i)+' · '+TABS[i.status][1];
  return kindOf(i);
}
function row(i){
  const n=i.type==='show'&&nextEp(i), tot=aired(i).length, prog=i.status==='watching'&&tot;
  let extra=i.rating?`<small class="starline" aria-label="${i.rating} out of 5 stars">${starText(i.rating)}</small>`:'';
  if(i.status==='watched'&&i.eps.length&&left(i)&&i.epsAt)extra+=`<small class="new">${plural(left(i),'episode')} to watch</small>`;
  if(prog)extra=`<small>${n?`Next: S${n[0]} E${n[1]}`:'All caught up'}</small><div class="bar"><i style="width:${Math.round((tot-left(i))/tot*100)}%"></i></div>`;
  return `<div class="row ${sel===i.id?'sel':''}"><button class="hit" data-act="open" data-id="${esc(i.id)}">${poster(i)}<span class="txt"><b>${esc(i.title)}</b><small>${esc(sub(i))}</small>${extra}</span></button>${
    i.status==='watching'&&(n||i.type==='movie')?`<button class="btn tick" data-act="${n?'tick':'done'}" data-id="${esc(i.id)}" aria-label="Mark ${esc(i.title)} ${n?`season ${n[0]} episode ${n[1]} `:''}watched">Seen</button>`:''}</div>`;
}
const EMPTY={watching:['Nothing on right now','Add something you’ve started and it shows up here with the next episode ready to check off.'],want:['No plans yet','Heard about something good? Add it here so you don’t forget it.'],watched:['The first one’s free','Add the movies and shows you’ve already seen, or paste a whole list at once.']};
function drawList(){
  const l=shown(), n=items.filter(i=>i.status===ui.tab);
  $('#signText').textContent=term?'Search':TABS[ui.tab][0];
  const m=n.filter(i=>i.type==='movie').length;
  $('#signSub').textContent=term?plural(l.length,'match').replace('matchs','matches'):plural(m,'movie')+', '+plural(n.length-m,'show');
  $('#list').innerHTML=(ui.tab==='want'&&!term&&l.length>1?`<button class="btn wide" data-act="pick">Pick one for me</button>`:'')+l.map(row).join('')||
    (term||(ui.kind&&n.length)?`<div class="empty"><h2 class="gothic">No matches</h2><p>Nothing in your list fits that.</p><button class="btn" data-act="clear">Clear search</button></div>`
    :`<div class="empty"><h2 class="gothic">${EMPTY[ui.tab][0]}</h2><p>${EMPTY[ui.tab][1]}</p><button class="btn red" data-act="add">Add one</button>${ui.tab==='watched'?'<button class="btn" data-act="paste">Paste a list</button>':''}</div>`);
}
const STAR='M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z';
function stars(r){return [1,2,3,4,5].map(n=>{const f=r>=n?100:r>=n-.5?50:0;return `<button data-act="rate" data-n="${n}" aria-label="${plural(n,'star')}" aria-pressed="${Math.ceil(r)===n}"><svg viewBox="0 0 24 24"><defs><linearGradient id="g${n}"><stop offset="${f}%" stop-color="#ffc93c"/><stop offset="${f}%" stop-color="#243560"/></linearGradient></defs><path d="${STAR}" fill="url(#g${n})" stroke="#ffc93c" stroke-width="1.2" stroke-linejoin="round"/></svg></button>`}).join('')+`<output>${r?r+' of 5':'Tap to rate'}</output>`}
let openSeasons=new Set();
function drawDetail(){
  const d=$('#detail'), i=get(sel); $('#app').classList.toggle('open',!!i); $('#left').inert=!!i&&!wide.matches;
  if(!i){d.innerHTML=`<div class="empty"><h2 class="gothic">${items.length?'Pick a title':'Roll the opening credits'}</h2><p>${items.length?'Its rating, notes and episodes open here.':'Everything you add stays on this device.'}</p></div>`;return}
  const n=nextEp(i), ss=[...new Set(i.eps.map(e=>e[0]))], t=today();
  let show='';
  if(i.type==='show'){
    show=`<div class="sec"><h3>Episodes</h3>`+(n?`<div class="next"><div><b>S${n[0]} E${n[1]}${n[2]?' '+esc(n[2]):''}</b><div class="hint">${plural(left(i),'episode')} left</div></div><button class="btn tick" data-act="tick" data-id="${esc(i.id)}">Seen</button></div>`:i.eps.length?`<p class="hint" style="margin-bottom:10px">You’re all caught up.</p>`:'')
    +ss.map(s=>{const es=i.eps.filter(e=>e[0]===s), av=aired(i).filter(e=>e[0]===s), done=av.filter(e=>i.seen[k(e)]).length;
      return `<details data-s="${s}" ${openSeasons.has(s)?'open':''}><summary>Season ${s}<span>${done} of ${es.length}</span></summary>${av.length?`<button class="btn wide" data-act="season" data-s="${s}">${done===av.length?'Unmark season':'Mark season as seen'}</button>`:''}${es.map(e=>{const off=!av.includes(e);return `<label class="ep"><input type="checkbox" data-ep="${k(e)}" ${i.seen[k(e)]?'checked':''} ${off?'disabled':''}><span>${e[1]}. ${esc(e[2]||'Episode '+e[1])}${off?`<br><small>${e[3]?'Airs '+esc(nice(e[3])):'No air date yet'}</small>`:''}</span></label>`}).join('')}</details>`}).join('')
    +(busy.has(i.id)?'<p class="hint">Loading episodes…</p>':failed.has(i.id)?`<p class="hint">Couldn’t load episodes.</p><button class="btn" data-act="reload">Try again</button>`:'')
    +(!i.tvmaze?`<form class="two" data-form="season" style="margin-top:10px"><label><span class="lab">Episodes in season ${Math.max(0,...ss)+1}</span><input name="n" type="number" inputmode="numeric" min="1" max="100" required></label><button class="btn">Add season</button></form>`:'')+`</div>`;
  }
  const y=d.scrollTop;
  d.innerHTML=`<button class="close" data-act="close">‹ ${wide.matches?'Close':'Back'}</button><div class="top">${poster(i,1)}<div style="min-width:0"><h2 class="gothic">${esc(i.title)}</h2><p>${esc(kindOf(i))}</p></div></div>
  <div class="seg" role="group" aria-label="Which list">${Object.keys(TABS).map(s=>`<button data-act="status" data-id="${s}" aria-pressed="${i.status===s}">${TABS[s][1]}</button>`).join('')}</div>
  <div class="sec"><h3>Your rating</h3><div class="stars">${stars(i.rating)}</div><p class="hint">Tap the same star again for a half.</p></div>
  ${i.status==='watched'?`<div class="sec"><label class="lab" for="won">Date watched</label><input id="won" type="date" max="${t}" value="${i.watchedOn}"></div>`:''}
  ${show}
  <div class="sec"><label class="lab" for="notes">Notes</label><textarea id="notes" rows="3" maxlength="5000" placeholder="Who you watched with, favorite part…">${esc(i.notes)}</textarea></div>
  ${i.about?`<p class="about">${esc(i.about)} <a style="color:inherit" target="_blank" rel="noopener" href="${i.tvmaze?'https://www.tvmaze.com/shows/'+i.tvmaze:'https://en.wikipedia.org/?curid='+i.wiki}">${i.tvmaze?'From TVmaze':'From Wikipedia'}</a></p>`:''}
  <div class="sec"><button class="btn danger" data-act="remove">Remove from my list</button></div>`;
  d.scrollTop=y;
}
function draw(bg){ // bg: a background refresh, which must not interrupt typing
  const a=document.activeElement, typing=a&&a.closest('#detail')&&/^(TEXTAREA|INPUT)$/.test(a.tagName)&&a.type!=='checkbox';
  const at=a?.dataset?.act&&!a.closest('dialog')?`[data-act="${a.dataset.act}"]${a.dataset.id?`[data-id="${CSS.escape(a.dataset.id)}"]`:''}${a.dataset.n?`[data-n="${a.dataset.n}"]`:''}${a.dataset.s?`[data-s="${a.dataset.s}"]`:''}`:a?.dataset?.ep?`[data-ep="${a.dataset.ep}"]`:'', box=a?.closest('#detail,#list,#nav');
  drawNav();drawList(); if(!(bg&&typing))drawDetail();
  if(at&&box)box.querySelector(at)?.focus({preventScroll:true});
}

/* ---------- toast + sheets ---------- */
let tt,undo;
function toast(msg,fn){
  const t=$('#toast');undo=fn;t.innerHTML=`<span>${esc(msg)}</span>${fn?'<button data-act="undo">Undo</button>':''}`;
  const dlg=$('#dlg');(dlg.open?dlg:document.body).append(t); // stay above an open sheet
  t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),fn?7000:3500);
}
const dlg=$('#dlg');
function sheet(title,body,short){document.body.append($('#toast'));dlg.className=short?'short':'';dlg.innerHTML=`<div class="pane"><header><h2 class="gothic">${title}</h2><button class="close" style="padding:0 0 0 14px" data-act="shut">Done</button></header>${body}</div>`;if(!dlg.open)dlg.showModal()}
dlg.addEventListener('close',()=>{document.body.append($('#toast'));draw()});
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
let results=[],run=0,timer;
function addSheet(){
  results=[];
  sheet('Add to your list',`<label style="margin-top:8px"><span class="sr">Movie or show name</span><input id="find" type="search" placeholder="Movie or show name" autocomplete="off" enterkeyhint="search"></label><div class="scroll" id="found"></div>`);
  drawFound('idle');$('#find').focus();
}
function drawFound(state){
  const f=$('#found');if(!f)return; const q=$('#find').value.trim();
  const manual=q?`<div class="sec"><h3>Not there? Add “${esc(q)}” yourself</h3><div class="seg"><button data-act="manual" data-id="movie">It’s a movie</button><button data-act="manual" data-id="show">It’s a show</button></div></div>`:'';
  f.innerHTML=(state==='idle'?`<p class="hint">Type a name to find it, or bring in a list you already have.</p><button class="btn" style="margin-top:12px" data-act="paste">Paste a list</button>`:'')
   +results.map((r,n)=>{const h=dupe(r);return `<div class="res">${poster(r)}<div class="txt"><b>${esc(r.title)}</b><small>${esc([kindOf(r),r.by].filter(Boolean).join(' · '))}</small></div>${h?`<small style="color:var(--bulb)">In ${TABS[h.status][1]}</small>`:`<button class="btn" data-act="choose" data-n="${n}" aria-label="Add ${esc(r.title)}">Add</button>`}</div>${r.pick&&!h?`<div class="seg pick" role="group" aria-label="Add to which list" style="padding:0">${Object.keys(TABS).map(s=>`<button data-act="put" data-n="${n}" data-id="${s}">${TABS[s][1]}</button>`).join('')}</div>`:''}`}).join('')
   +(state==='wait'?'<p class="hint">Searching…</p>':state==='fail'?'<p class="hint">Search isn’t reachable right now. You can still add it yourself.</p>':state==='part'?'<p class="hint">Some results couldn’t load. Try again in a minute if yours is missing.</p>':state==='done'&&!results.length?'<p class="hint">No results. Check the spelling, or add it yourself.</p>':'')+manual;
}
async function lookup(q){
  const me=++run; results=[]; if(q.length<2){drawFound(q?'done':'idle');return} drawFound('wait');
  let bad=0,lists=[[],[]],open=2; const n=norm(q), sc=r=>norm(r.title)===n?0:norm(r.title).startsWith(n)?1:norm(r.title).includes(n)?2:3;
  await Promise.all([findShows,findMovies].map(async(f,j)=>{
    try{lists[j]=await f(q)}catch{bad++} open--; if(me!==run)return;
    const mix=[];for(let x=0;x<20;x++)for(const l of lists)if(l[x])mix.push([l[x],x]);
    const picked=results.find(r=>r.pick);results=mix.sort((a,b)=>sc(a[0])-sc(b[0])||a[1]-b[1]).map(x=>x[0]);if(picked){const p=results.find(r=>r.type===picked.type&&r.title===picked.title&&r.year===picked.year);if(p)p.pick=1}
    drawFound(open?'wait':bad===2?'fail':bad?'part':'done');
  }));
}
function pasteSheet(){
  sheet('Paste a list',`<div class="scroll"><form class="stack" data-form="paste"><label><span class="lab">One title per line</span><textarea name="t" rows="7" required placeholder="Black Panther (2018) 5/5&#10;Creed 9/10&#10;Remember the Titans"></textarea></label>
  <div class="two"><label><span class="lab">These are</span><select name="type"><option value="movie">Movies</option><option value="show">Shows</option></select></label><label><span class="lab">Put them in</span><select name="status"><option value="watched">Watched</option><option value="watching">Watching</option><option value="want">Want</option></select></label></div>
  <button class="btn red">Add these</button><p class="hint">Years and scores are picked up if you include them. Posters fill in on their own.</p></form></div>`);
}
function parseLine(s){
  let t=s.replace(/^\s*(?:\d{1,3}[.)]\s+|[-*•–]\s+|\[[ x]?\]\s*)/i,'').trim(),rating=0,year='',m;
  if(m=t.match(/[\s\-–:,(]*\b(\d{1,2}(?:\.\d)?)\s*\/\s*(10|5)\)?\s*$/)){if(+m[1]<=+m[2]){rating=+m[1]*5/+m[2];t=t.slice(0,m.index)}}
  else if(m=t.match(/[\s\-–:,]*([★⭐️]+)(½)?\s*$/u)){rating=Math.min(5,[...m[1]].filter(c=>c==='★'||c==='⭐').length+(m[2]?.5:0));t=t.slice(0,m.index)}
  if(m=t.match(/\s*[([]((?:19|20)\d\d)[)\]]\s*$/)){year=m[1];t=t.slice(0,m.index)}
  t=t.replace(/[\s\-–:,]+$/,'').trim(); return t?{title:t,year,rating}:null;
}
function moreSheet(){
  const w=items.filter(i=>i.status==='watched'), r=items.filter(i=>i.rating), eps=items.reduce((a,i)=>a+i.eps.filter(e=>i.seen[k(e)]).length,0), y=today().slice(0,4);
  const s=(n,l)=>`<div><b class="gothic">${n}</b>${l}</div>`;
  sheet('Your numbers',`<div class="scroll"><div class="stats">${s(w.filter(i=>i.type==='movie').length,'movies watched')}${s(w.filter(i=>i.type==='show').length,'shows finished')}${s(eps,'episodes seen')}${s(w.filter(i=>i.watchedOn.startsWith(y)).length,'finished in '+y)}${s(r.length?(r.reduce((a,i)=>a+i.rating,0)/r.length).toFixed(1):'–','average stars')}${s(items.filter(i=>i.status==='want').length,'still to watch')}</div>
  <div class="sec stack"><button class="btn" data-act="paste">Paste a list</button><button class="btn" data-act="backup" ${items.length?'':'disabled'}>Save a backup</button><button class="btn" data-act="restore">Bring back a backup</button><input id="file" type="file" accept=".json,application/json" hidden></div>
  <p class="hint" style="margin-top:14px">Your list lives only on this device. Save a backup now and then, and use it to move to a new phone.</p>
  <p class="hint">Show details from <a style="color:inherit" href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze</a>. Movie details from <a style="color:inherit" href="https://en.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a>. Both CC BY-SA.</p></div>`);
}
async function backup(){
  const f=new File([JSON.stringify({app:'seen-it',version:1,saved:new Date().toISOString(),items})],'seen-it-backup-'+today()+'.json',{type:'application/json'});
  if(navigator.canShare?.({files:[f]})&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);toast('Backup saved');
}
async function restore(file){
  try{
    const d=JSON.parse(await file.text());if(!Array.isArray(d.items))throw 0;
    const old=items.slice();let a=0,u=0;
    for(const x of d.items.map(clean).filter(Boolean)){const n=items.findIndex(i=>i.id===x.id);if(n<0){if(!dupe(x)){items.push(x);a++}}else if(x.updated>items[n].updated){items[n]=x;u++}}
    save();dlg.close();toast(a||u?`Added ${a}, updated ${u}`:'Everything in that backup is already here',a||u?()=>{items=old;save();draw()}:null);
  }catch{toast('That file isn’t a Seen It backup')}
}

/* ---------- moving around ---------- */
const wide=matchMedia('(min-width:640px)');wide.addEventListener('change',()=>draw());
let opener=null;
function openItem(id){
  const i=get(id);if(!i)return; if(!sel)history.pushState({d:1},'');opener=id;
  sel=id;openSeasons=new Set();const n=nextEp(i);if(n&&i.status==='watching')openSeasons.add(n[0]);
  draw();$('#detail').scrollTop=0;if(!wide.matches)$('#detail .close').focus();
  if(i.tvmaze&&Date.now()-i.epsAt>864e5)loadEps(i);
}
function closeItem(){if(sel)history.back()}
addEventListener('popstate',()=>{if(dlg.open)dlg.close();if(sel){sel=null;document.activeElement?.blur();draw();$(`[data-act=open][data-id="${CSS.escape(opener)}"]`)?.focus({preventScroll:true})}});
const ACT={
  tab(b){ui.tab=b.dataset.id;term=$('#q').value='';save();draw();$('#list').scrollTop=0},
  add:addSheet,more:moreSheet,paste:pasteSheet,backup,shut(){dlg.close()},restore(){$('#file').click()},
  open(b){openItem(b.dataset.id)},close:closeItem,
  clear(){term=$('#q').value='';ui.kind=$('#kind').value='';save();draw()},
  pick(){const l=items.filter(i=>i.status==='want'&&(!ui.kind||i.type===ui.kind)&&i.id!==sel);const i=l[Math.floor(Math.random()*l.length)];if(i){openItem(i.id);toast('Tonight: '+i.title)}},
  tick(b){const i=get(b.dataset.id),n=nextEp(i);if(!n)return;const f=mark(i,[n],1);draw();if(!$('#toast').textContent.includes('Finished')||i.status!=='watched')toast(`Seen S${n[0]} E${n[1]}`,()=>{Object.assign(i,f);touch(i);draw()})},
  done(b){const i=get(b.dataset.id),f=snap(i);setStatus(i,'watched');draw();toast('Moved to Watched',()=>{Object.assign(i,f);touch(i);draw()})},
  status(b){const i=get(sel),f=snap(i);if(i.status===b.dataset.id)return;setStatus(i,b.dataset.id);draw();toast('Moved to '+TABS[i.status][1],()=>{Object.assign(i,f);i.markAll=false;touch(i);draw()})},
  rate(b){const i=get(sel),n=+b.dataset.n;i.rating=i.rating===n?n-.5:i.rating===n-.5?0:n;touch(i);draw()},
  season(b){const i=get(sel),s=+b.dataset.s,es=aired(i).filter(e=>e[0]===s),on=!es.every(e=>i.seen[k(e)]);mark(i,es,on);draw()},
  reload(){loadEps(get(sel));draw()},
  remove(){const i=get(sel),n=items.indexOf(i);items.splice(n,1);save();closeItem();draw();toast('Removed '+i.title,()=>{items.splice(n,0,i);save();draw()})},
  choose(b){const r=results[b.dataset.n],p=r.pick;results.forEach(x=>x.pick=0);r.pick=!p;const y=$('#found').scrollTop;drawFound('done');$('#found').scrollTop=y;$('#found .pick button')?.focus({preventScroll:true})},
  put(b){const r=results[b.dataset.n];add(r,b.dataset.id);const y=$('#found').scrollTop;drawFound('done');$('#found').scrollTop=y;toast(`Added to ${TABS[b.dataset.id][1]}`)},
  manual(b){results.forEach(x=>x.pick=0);const t=$('#find').value.trim(),h=dupe({type:b.dataset.id,title:t});if(h){toast('Already in '+TABS[h.status][1]);return}results.unshift({type:b.dataset.id,title:t,year:'',poster:'',about:'',by:'Added by you',pick:1});drawFound('done');$('#found').scrollTop=0},
  undo(){const f=undo;undo=null;$('#toast').classList.remove('on');f?.()}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)ACT[b.dataset.act]?.(b)});
document.addEventListener('input',e=>{const t=e.target;
  if(t.id==='q'){term=t.value.trim();drawList()}
  else if(t.id==='find'){clearTimeout(timer);run++;const q=t.value.trim();timer=setTimeout(()=>lookup(q),450)}
  else if(t.id==='notes'){const i=get(sel);i.notes=t.value;touch(i)}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='kind'||t.id==='sort'){ui[t.id]=t.value;save();drawList()}
  else if(t.id==='won'){const i=get(sel);i.watchedOn=t.value;touch(i);drawList()}
  else if(t.id==='file'&&t.files[0])restore(t.files[0]);
  else if(t.dataset.ep){const i=get(sel);mark(i,i.eps.filter(x=>k(x)===t.dataset.ep),t.checked);draw()}
});
document.addEventListener('toggle',e=>{const s=e.target.dataset?.s;if(s)openSeasons[e.target.open?'add':'delete'](+s)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sel&&!dlg.open)closeItem();if(e.key==='Enter'&&e.target.id==='find'){clearTimeout(timer);lookup(e.target.value.trim());e.target.blur()}});
document.addEventListener('submit',e=>{const f=e.target;if(!f.dataset.form)return;e.preventDefault();
  if(f.dataset.form==='season'){const i=get(sel),s=Math.max(0,...i.eps.map(x=>x[0]))+1,n=Math.min(100,+f.n.value|0);if(n<1)return;for(let x=1;x<=n;x++)i.eps.push([s,x,'','']);if(i.status==='watched')i.eps.forEach(x=>i.seen[k(x)]=1);i.markAll=false;touch(i);document.activeElement.blur();draw()}
  else{const old=items.slice();let a=0,d=0;for(const l of f.t.value.split('\n')){const r=parseLine(l);if(!r)continue;r.type=f.type.value;r.bulk=1;if(dupe(r)){d++;continue}add(r,f.status.value);a++}
    ui.tab=f.status.value;save();dlg.close();draw();toast(`Added ${a}`+(d?`, skipped ${d} already in your list`:''),a?()=>{items=old;save();draw()}:null);if(a)fillPosters()}
});

history.replaceState(null,'');load();$('#kind').value=ui.kind;$('#sort').value=ui.sort;draw();
navigator.storage?.persist?.().catch(()=>{});
// Look for new episodes of shows in the list, a few at a time.
(async()=>{for(const i of items.filter(i=>i.tvmaze&&i.status!=='want'&&Date.now()-i.epsAt>3*864e5).slice(0,12)){await loadEps(i);if(failed.has(i.id))break;await new Promise(r=>setTimeout(r,700))}fillPosters()})();
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});

'use strict';
const KEY='wallet-v1',$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const gbp=n=>(n<-0.004?'−':'')+'£'+Math.abs(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=()=>iso(new Date());
const mName=m=>new Date(m+'-15').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>{let s=String(v).replace(/[£€\s+]/g,'').replace('−','-').replace('EUR','');
 if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');
 const n=Number(s.replace(/,/g,''));return s&&isFinite(n)?Math.round(n*100)/100:null};
let S=null,tab='home',month=today().slice(0,7),q='';
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}
const r2=n=>Math.round(n*100)/100;
const rate=()=>S.rate||1.19;
const curOf=id=>acc(id)?.cur||'GBP';
const money=(n,c)=>c==='EUR'?gbp(n).replace('£','€'):gbp(n);
const conv=(n,from,to)=>from===to?n:r2(from==='GBP'?n*rate():n/rate());
const val=t=>t.gbp??t.amt;
const inGBP=a=>conv(bal(a),a.cur||'GBP','GBP');
function withFx(t){if(t.type==='transfer'){if(curOf(t.acc)!==curOf(t.to))t.amt2=t.amt2??conv(t.amt,curOf(t.acc),curOf(t.to))}else delete t.amt2;
 if(curOf(t.acc)==='EUR')t.gbp=t.gbp??conv(t.amt,'EUR','GBP');else delete t.gbp;return t}
const tagFor=(date,category)=>(S.tags||[]).find(g=>g.from&&date>=g.from&&date<=(g.to||g.from)&&category!=='Home & Bills')?.name;
function autoTag(t){if(t.type==='expense'&&!t.rec&&!t.tag&&!t.nd){const g=tagFor(t.date,t.cat);if(g)t.tag=g}return t}
function addMonths(d,n,day){const[y,m]=d.split('-').map(Number),last=new Date(y,m-1+n+1,0).getDate();return iso(new Date(y,m-1+n,Math.min(day,last),12))}
function migrate(){for(const r of S.recurring){if(r.every)continue;r.every=({Annual:12,Yearly:12,Quarterly:3})[r.freq]||1;r.type=r.type||'expense';
 if(r.every===1){const base=S.cutover.slice(0,8)+'01';r.next=addMonths(base,1,r.day);r.auto=true}else{r.next='';r.auto=false}}}
const sameAs=(r,date)=>S.tx.some(t=>t.acc===r.acc&&Math.abs(t.amt-r.amt)<.01&&Math.abs(new Date(t.date)-new Date(date))<=5*864e5&&!t.nd&&(!t.rec||t.rec===r.id));
function record(r,date){let amt=r.amt;if(r.type==='debt'){const d=debtOf(r.debt);if(!d)return;amt=Math.min(amt,owedOn(d,date).owed);if(amt<=0.005)return}
 S.tx.push(withFx({id:uid(),type:r.type,acc:r.acc,...(r.type==='transfer'?{to:r.to}:{}),cat:r.cat,desc:r.desc,amt,date,rec:r.id,...(r.type==='debt'?{debt:r.debt,ts:Date.now()}:{})}))}
const balAt=(a,date)=>bal(a)-(bal(a)-a.opening-S.tx.reduce((s,t)=>{if(t.h||t.date>date)return s;
 if(t.acc===a.id)s+=t.type==='income'?t.amt:-t.amt;if(t.type==='transfer'&&t.to===a.id)s+=t.amt2??t.amt;return s},0));
function postInterest(){let n=0;for(const a of S.accounts){if(!a.rate||!a.intNext)continue;
 while(a.intNext<today().slice(0,7)){const[y,m]=a.intNext.split('-').map(Number),days=new Date(y,m,0).getDate();let v=0;
  for(let d=1;d<=days;d++)v+=Math.max(0,balAt(a,a.intNext+'-'+String(d).padStart(2,'0')))*a.rate/36500;
  v=r2(v);if(v>0){if(!S.categories.some(c=>c.name==='Interest'))S.categories.push({name:'Interest',kind:'income',budget:null,months:{}});
   S.tx.push(withFx({id:uid(),type:'income',acc:a.id,cat:'Interest',desc:'Interest · '+a.name,amt:v,date:a.intNext+'-'+days,intFor:a.intNext}))}
  a.intNext=iso(new Date(y,m,1,12)).slice(0,7);n++}}return n}
function post(){if(!S)return 0;migrate();let n=0,moved=false;for(const r of S.recurring){if(!r.active||!r.auto||!r.next||!acc(r.acc)||(r.type==='transfer'&&!acc(r.to))||(r.type==='debt'&&!debtOf(r.debt)))continue;
 for(let i=0;i<120&&r.next<=today();i++){if(!sameAs(r,r.next)){record(r,r.next);n++}r.next=addMonths(r.next,r.every,r.day);moved=true}}const k=postInterest();if(moved||k)save();return n+k}
const freq=n=>n===1?'Every month':n===12?'Every year':n===24?'Every 2 years':`Every ${n} months`;
const nice=d=>new Date(d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
function recRow(r){return `<div class="row" data-editrec="${r.id}"><div><span class="t">${esc(r.desc)}</span><small class="${r.next?'':'bad'}">${freq(r.every)} · ${esc(acc(r.acc)?.name)}<br>${!r.active?'Paused':!r.next?'Set the next date':(r.auto?'Automatic on ':'Due ')+nice(r.next)}</small></div><span class="amt ${r.type==='income'?'good':''}">${r.type==='income'?'+':''}${money(r.amt,curOf(r.acc))}</span></div>`}
function save(){S.changed=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('Could not save on this device. Back up your data now.')}}
const blank=()=>({v:1,cutover:today(),accounts:[{id:'main',name:'Current account',type:'current',include:true,opening:0}],
 categories:[['Salary','income'],['Other income','income'],['Home & Bills','expense'],['Transport & Travel','expense'],['Groceries','expense'],['Eating Out & Social','expense'],['Shopping','expense'],['Health','expense'],['Sport','expense'],['Other / Fees','expense'],['Savings','saving'],['Pension','saving'],['Transfer','transfer'],['Adjustment','adjust']].map(([name,kind])=>({name,kind,budget:null,months:{}})),tx:[],rules:[],recurring:[],seen:[]});
const acc=id=>S.accounts.find(a=>a.id===id);
const cat=n=>S.categories.find(c=>c.name===n)||{name:n,kind:'expense',months:{}};
const bal=a=>Math.round((a.opening+S.tx.reduce((s,t)=>{if(t.h)return s;
 if(t.type==='income'&&t.acc===a.id)s+=t.amt;if(t.type!=='income'&&t.acc===a.id)s-=t.amt;if(t.type==='transfer'&&t.to===a.id)s+=t.amt2??t.amt;return s},0))*100)/100;
const spent=(c,m)=>S.tx.reduce((s,t)=>s+(t.type==='expense'&&t.cat===c&&t.date.startsWith(m)?val(t):0),0);
const limit=(c,m)=>c.months?.[m]??c.budget;
const income=m=>S.tx.reduce((s,t)=>s+(t.type==='income'&&cat(t.cat).kind==='income'&&t.date.startsWith(m)?val(t):0),0);

const bar=(v,max)=>`<div class="bar"><i class="${v>max+.004?'over':''}" style="width:${Math.max(0,Math.min(100,max?v/max*100:v?100:0))}%"></i></div>`;
const monthBar=()=>`<div class="month"><button data-do="prev" aria-label="Previous month">‹</button><span>${mName(month)}</span><button data-do="next" aria-label="Next month">›</button></div>`;
function txRow(t){const sign=t.type==='income'?'+':t.type==='transfer'?'':'−';
 const where=t.type==='transfer'?`${esc(acc(t.acc)?.name)} → ${esc(acc(t.to)?.name)}`:`${esc(t.cat)} · ${esc(acc(t.acc)?.name)}`;
 const when=t.nd?'':new Date(t.date+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · ';
 const c=curOf(t.acc),extra=(t.eur&&c==='GBP'?' · '+money(t.eur,'EUR'):'')+(t.tag?' · #'+esc(t.tag):'');
 return `<div class="row" data-tx="${t.id}"><div><span class="t">${esc(t.desc||t.cat)}</span><small>${when}${where}${extra}</small></div><span class="amt ${t.type==='income'?'good':''}">${sign}${money(t.amt,c)}</span></div>`}
function catRows(all){const list=S.categories.filter(c=>c.kind==='expense').map(c=>({c,s:spent(c.name,month),l:limit(c,month)})).filter(x=>all||x.s||x.l);
 list.sort((a,b)=>b.s-a.s);
 return list.map(({c,s,l})=>`<div class="row" data-cat="${esc(c.name)}"><div><div style="display:flex;justify-content:space-between"><span>${esc(c.name)}</span><span class="amt">${gbp(s)}</span></div>${bar(s,l??s)}<small class="${l!=null&&s>l+.004?'bad':''}">${l==null?'No limit set':s>l+.004?gbp(s-l)+' over '+gbp(l):gbp(l-s)+' left of '+gbp(l)}${c.months?.[month]!=null?' · this month only':''}</small></div></div>`).join('')||'<div class="row"><small>Nothing yet this month.</small></div>'}
function totals(){let l=0,s=0,all=0;for(const c of S.categories.filter(c=>c.kind==='expense')){const x=spent(c.name,month),m=limit(c,month);all+=x;if(m!=null){l+=m;s+=x}}return{l,s,all}}

const views={
 home(){const inc=S.accounts.filter(a=>a.include),total=inc.reduce((s,a)=>s+inGBP(a),0),other=S.accounts.filter(a=>!a.include&&a.type!=='pension').reduce((s,a)=>s+inGBP(a),0),t=totals();
  const due=S.recurring.filter(r=>r.active&&r.type!=='income'&&r.next&&r.next.startsWith(month)&&r.next>=today()).sort((a,b)=>a.next.localeCompare(b.next));
  const stale=!S.backup||(S.changed>S.backup&&Date.now()-S.backup>7*864e5);
  return `<div style="display:flex;justify-content:space-between;align-items:center"><h1>Wallet</h1><button data-do="settings">Settings</button></div>
  ${stale?'<div class="banner" data-do="backup">Your data lives only on this phone. Tap to back it up.</div>':''}
  <div class="hero"><small>Spending money</small><b>${gbp(total)}</b><small>Savings, investments and pots: ${gbp(other)}</small></div>
  ${monthBar()}
  <div class="card"><div class="row" data-tab="budgets"><div><small>${t.l&&t.s>t.l?'Over budget by':'Left in budget'}</small><div class="amt ${t.s>t.l&&t.l?'bad':''}" style="font-size:24px">${t.l?gbp(Math.abs(t.l-t.s)):'Set limits'}</div>${bar(t.s,t.l)}<small>Spent ${gbp(t.all)} · Income ${gbp(income(month))}</small></div></div></div>
  <h2>Trips & tags</h2><div class="card">${(S.tags||[]).slice().reverse().map(g=>{const r=S.tx.filter(t=>t.tag===g.name&&t.type==='expense');return `<div class="row" data-tag="${esc(g.name)}"><div><span class="t">${esc(g.name)}</span><small>${g.from?nice(g.from)+' – '+nice(g.to||g.from)+' · ':''}${r.length} expenses</small></div><span class="amt">${gbp(r.reduce((s,t)=>s+val(t),0))}</span></div>`}).join('')}<div class="row" data-do="newtag"><span>+ New trip or tag</span></div></div>
  ${trend()}
  ${debtPaid(month)?`<div class="card"><div class="row" data-seg="debts" data-tab="wealth"><div>Debt repayments<br><small>Outside your budgets</small></div><span class="amt">${gbp(debtPaid(month))}</span></div></div>`:''}
  <h2>Where it went</h2><div class="card">${catRows(false)}</div>
  ${due.length?`<h2>Coming up this month</h2><div class="card">${due.map(recRow).join('')}</div>`:''}`},
 recurring(){const sorted=[...S.recurring].sort((a,b)=>(b.active-a.active)||(a.next||'').localeCompare(b.next||''));
  const per=S.recurring.filter(r=>r.active&&(r.type==='expense'||r.type==='debt')).reduce((s,r)=>s+conv(r.amt,curOf(r.acc),'GBP')/r.every,0);
  const g=(title,k)=>{const a=sorted.filter(r=>r.type===k);return a.length?`<h2>${title}</h2><div class="card">${a.map(recRow).join('')}</div>`:''};
  return `<h1>Recurring</h1><div class="hero"><small>Payments, averaged per month</small><b>${gbp(per)}</b></div><button class="p" data-do="newrec" style="margin:0">+ New recurring payment</button>${g('Debt repayments','debt')}${g('Payments','expense')}${g('Money in','income')}${g('Transfers','transfer')}`},
 activity(){return `<h1>Activity</h1>${monthBar()}<input id="q" placeholder="Search all months" value="${esc(q)}"><div id="list" style="margin-top:10px">${list()}</div>`},
 budgets(){const t=totals();return `<h1>Budgets</h1>${monthBar()}<div class="card"><div class="row"><div>Budgeted ${gbp(t.l)}<br><small>Spent in those categories ${gbp(t.s)}</small></div></div></div><div class="card">${catRows(true)}</div>${debtPaid(month)?`<div class="card"><div class="row" style="cursor:default"><div>Debt repayments<br><small>Not part of budgets</small></div><span class="amt">${gbp(debtPaid(month))}</span></div></div>`:''}${categoryPie()}<button class="g" data-do="newcat">+ New category</button>`},
 pots(){const group=(title,f)=>{const a=S.accounts.filter(f);return a.length?`<h2>${title}</h2><div class="card">${a.map(x=>{const b=bal(x),c=x.cur||'GBP';return `<div class="row" data-acc="${x.id}"><div><span class="t">${esc(x.name)}</span>${x.target?bar(b,x.target).replace('over','')+`<small>${Math.round(b/x.target*100)}% of ${money(x.target,c)}</small>`:`<small>${esc(x.type)}</small>`}</div><span class="amt ${b<0?'bad':''}">${money(b,c)}</span></div>`}).join('')}</div>`:''};
  return `<button class="p" data-do="newpot" style="margin:0">+ New pot or account</button>${group('Pots and savings',a=>['pot','reserve'].includes(a.type))}${group('Everyday accounts',a=>['current','card'].includes(a.type))}${group('Investments and pension',a=>['investment','pension'].includes(a.type))}`}
};
function list(){const r=S.tx.filter(t=>q?(t.desc+' '+t.cat+' '+(t.tag||'')).toLowerCase().includes(q.toLowerCase()):t.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date));
 return r.length?`<div class="card">${r.slice(0,250).map(txRow).join('')}</div>${r.length>250?'<small>Showing the latest 250.</small>':''}`:'<small>No entries.</small>'}

function render(){
 if(!S){$('#nav').innerHTML='';$('#m').innerHTML=`<h1>Wallet</h1><div class="card"><div class="row"><div>Load your data file (or a backup) to begin. It stays on this device.</div></div></div><button class="p" data-do="load">Load data file</button><button class="g" data-do="empty">Start empty</button>`;return}
 $('#m').innerHTML=views[tab]();
 const b=(id,l)=>`<button data-tab="${id}" class="${tab===id?'on':''}">${l}</button>`;
 $('#nav').innerHTML=b('home','Home')+b('activity','Activity')+b('budgets','Budgets')+'<button class="add" data-do="add" aria-label="Add">+</button>'+b('recurring','Recurring')+b('forecast','Forecast')+b('wealth','Wealth');
 const i=$('#q');if(i)i.oninput=()=>{q=i.value;$('#list').innerHTML=list()};
}
const D=$('#d');
function sheet(title,body){D.innerHTML=`<div class="head"><h1 style="font-size:20px;margin:0">${title}</h1><button data-do="close">Close</button></div>${body}`;if(!D.open)D.showModal();D.scrollTop=0}
const close=()=>{D.close();render()};
const opts=(list,sel)=>list.map(([v,l])=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(l)}</option>`).join('');
const accOpts=s=>opts(S.accounts.map(a=>[a.id,a.name]),s);
const catOpts=(s,kinds)=>opts(S.categories.filter(c=>kinds.includes(c.kind)).map(c=>[c.name,c.name]),s);

/* round-ups: a payment sends the difference to the next pound into the chosen pot */
const roundUp=n=>n>0?((100-Math.round(n*100)%100)%100)/100:0;
const linkedRound=id=>S.tx.find(t=>t.roundOf===id);
function setRoundUp(p,on){const old=linkedRound(p.id);if(old?.key)return;if(old)S.tx=S.tx.filter(x=>x!==old);
 const a=acc(p.acc),to=a&&acc(a.roundTo),n=roundUp(p.amt);
 if(on&&p.type==='expense'&&to&&to!==a&&n)S.tx.push(withFx({id:uid(),type:'transfer',acc:a.id,to:to.id,cat:'Transfer',desc:'Round up',amt:n,date:p.date,roundOf:p.id}))}
function editTx(t,preset){
 const isNew=!t;t=t||{type:'expense',amt:'',desc:'',cat:'Groceries',acc:S.accounts[0].id,date:today(),...preset};
 let type=t.type,cur=t.eur?'EUR':curOf(t.acc),touched=false,tagTouched=!isNew,ru=isNew||!!linkedRound(t.id);
 const draw=()=>{
  const el=(id,d)=>$('#'+id)?.value??d;
  const v={amt:el('amt',t.eur??t.amt),desc:el('desc',t.desc),date:el('date',t.date),a:el('a',t.acc),to:el('to',t.to),c:el('c',t.cat),tag:el('tag',t.tag||''),
   other:el('other',type==='transfer'?(t.amt2??''):(t.eur?t.amt:''))};
  if(!tagTouched&&type==='expense')v.tag=tagFor(v.date,v.c)||'';
  const a=curOf(v.a),b=type==='transfer'?curOf(v.to||S.accounts[0].id):null;
  if(type==='transfer')cur=a;
  const need=type==='transfer'?(a!==b?b:null):(cur!==a?a:null);
  sheet(isNew?'Add':'Edit',`<div class="seg">${[['expense','Spend'],['income','Money in'],['transfer','Move'],...((S.debts||[]).length?[['debt','Debt']]:[])].map(([k,l])=>`<button data-type="${k}" class="${type===k?'on':''}">${l}</button>`).join('')}</div>
  ${type==='transfer'?'':`<div class="seg">${[['GBP','£ Pounds'],['EUR','€ Euros']].map(([k,l])=>`<button data-cur="${k}" class="${cur===k?'on':''}">${l}</button>`).join('')}</div>`}
  <label>Amount (${cur==='EUR'?'€':'£'})${type==='expense'?' · use a minus for a refund':''}</label><input id="amt" inputmode="decimal" value="${esc(v.amt)}">
  <label>${type==='transfer'?'From':'Account or pot'}</label><select id="a">${accOpts(v.a)}</select>
  ${type==='transfer'?`<label>To</label><select id="to">${accOpts(v.to)}</select>`:''}
  ${need?`<label>${type==='transfer'?'Amount received':'Amount on the account'} (${need==='EUR'?'€':'£'}), estimate you can correct</label><input id="other" inputmode="decimal" value="${esc(v.other)}">`:''}
  ${type==='debt'?`<label>Which debt</label><select id="debt">${opts(S.debts.map(d=>[d.id,d.name]),el('debt',t.debt))}</select>`:`<label>Category</label><select id="c">${catOpts(v.c,type==='expense'?['expense']:type==='income'?['income','adjust']:['transfer','saving'])}</select>`}
  ${type==='expense'?`<label>Trip or tag</label><select id="tag">${opts([['','None'],...(S.tags||[]).map(g=>[g.name,g.name])],v.tag)}</select>`:''}
  <label>Description</label><input id="desc" value="${esc(v.desc)}">
  <label>Date</label><input id="date" type="date" value="${esc(v.date)}">
  <label id="rul" style="display:none;gap:10px;align-items:center"><input type="checkbox" id="ru" ${ru?'checked':''}> <span id="rut"></span></label>
  <button class="p" id="ok">Save</button>${isNew?'':'<button class="g x" id="del">Delete</button>'}`);
  const showRound=()=>{const a=acc($('#a').value),to=type==='expense'&&a&&acc(a.roundTo),n=to?roundUp(num($('#other')?$('#other').value:$('#amt').value)):0;
   $('#rul').style.display=n?'flex':'none';if(n)$('#rut').textContent=`Round up ${money(n,a.cur)} into ${to.name}`};
  $('#ru').onchange=e=>ru=e.target.checked;
  const estimate=typed=>{const o=$('#other');if(!o||(o.value&&(!typed||touched)))return;const n=num($('#amt').value);o.value=n?conv(n,cur,need):''};
  estimate(false);showRound();$('#amt').oninput=()=>{estimate(true);showRound()};const o=$('#other');if(o)o.oninput=()=>{touched=true;showRound()};
  const tg=$('#tag');if(tg)tg.onchange=()=>tagTouched=true;
  for(const id of['a','to','date','c']){const x=$('#'+id);if(x)x.onchange=()=>{if(id==='a'&&type!=='transfer'&&isNew)cur=curOf(x.value);if(id==='a'||id==='to'){if($('#other'))$('#other').value='';touched=false}draw()}}
  $$('[data-type]').forEach(b=>b.onclick=()=>{type=b.dataset.type;draw()});
  $$('[data-cur]').forEach(b=>b.onclick=()=>{cur=b.dataset.cur;if($('#other'))$('#other').value='';touched=false;draw()});
  $('#ok').onclick=()=>{const amt=num($('#amt').value);if(!amt)return alert('Enter an amount.');
   const oth=$('#other')?num($('#other').value):null;if($('#other')&&!oth)return alert('Enter the second amount.');
   const n={...t,id:t.id||uid(),type,acc:$('#a').value,cat:type==='debt'?'Debt repayment':$('#c').value,desc:$('#desc').value.trim(),date:$('#date').value||today()};
   delete n.eur;delete n.amt2;delete n.gbp;delete n.tag;delete n.debt;if(type==='debt'){n.debt=$('#debt').value;if(isNew)n.ts=Date.now()}
   if(type==='transfer'){n.to=$('#to').value;if(n.to===n.acc)return alert('Pick two different accounts.');n.amt=amt;if(oth)n.amt2=oth}
   else{delete n.to;n.amt=oth??amt;
    if(cur==='EUR'&&curOf(n.acc)==='GBP')n.eur=amt;
    if(curOf(n.acc)==='EUR')n.gbp=cur==='GBP'?amt:(n.amt===t.amt&&t.gbp!=null?t.gbp:conv(n.amt,'EUR','GBP'))}
   if($('#tag')&&$('#tag').value)n.tag=$('#tag').value;
   withFx(n);
   if(n.date!==t.date)delete n.nd;
   if(isNew)S.tx.push(n);else{S.tx[S.tx.findIndex(x=>x.id===t.id)]=n;
    if(n.key&&(n.cat!==t.cat||n.type!==t.type||n.to!==t.to))learn(n)}
   if(isNew||!t.roundOf)setRoundUp(n,ru);
   save();close()};
  const del=$('#del');if(del)del.onclick=()=>{if(confirm('Delete this entry?')){S.tx=S.tx.filter(x=>x.id!==t.id&&(x.roundOf!==t.id||x.key));save();close()}};
 };
 D.innerHTML='';draw();
}
function editCat(c){
 const isNew=!c;
 sheet(isNew?'New category':esc(c.name),`${isNew?'<label>Name</label><input id="n">':''}
 <label>Monthly limit (£), used every month</label><input id="b" inputmode="decimal" value="${c?.budget??''}">
 ${isNew?'':`<label>Different limit for ${mName(month)} only (leave empty to use the monthly one)</label><input id="o" inputmode="decimal" value="${c.months?.[month]??''}">`}
 <button class="p" id="ok">Save</button>`);
 $('#ok').onclick=()=>{if(isNew){const name=$('#n').value.trim();if(!name||S.categories.some(x=>x.name===name))return alert('Choose a new name.');c={name,kind:'expense',months:{}};S.categories.push(c)}
  c.budget=num($('#b').value);const o=$('#o');if(o){c.months=c.months||{};const v=num(o.value);if(v==null)delete c.months[month];else c.months[month]=v}save();close()};
}
function viewCat(c){
 const r=S.tx.filter(t=>t.type==='expense'&&t.cat===c.name&&t.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date)||b.amt-a.amt);
 const s=spent(c.name,month),l=limit(c,month);
 sheet(esc(c.name),`<div class="month"><button id="pm">‹</button><span>${mName(month)}</span><button id="nm">›</button></div><p><small>${r.length} ${r.length===1?'expense':'expenses'}</small></p><div class="amt" style="font-size:28px">${gbp(s)}</div>${l==null?'<small>No limit set</small>':bar(s,l)+`<small class="${s>l+.004?'bad':''}">${s>l+.004?gbp(s-l)+' over '+gbp(l):gbp(l-s)+' left of '+gbp(l)}</small>`}
 <button class="g" id="lim">Change limit</button>${r.length?pie('Split',inside(r),''):''}<h2>What's inside</h2>${r.map(txRow).join('')||'<small>Nothing this month.</small>'}`);
 $('#lim').onclick=()=>editCat(c);$('#pm').onclick=()=>{shift(-1);viewCat(c)};$('#nm').onclick=()=>{shift(1);viewCat(c)};
}
function editTag(g){
 sheet(g?'Edit trip or tag':'New trip or tag',`<label>Name</label><input id="n" value="${esc(g?.name)}" placeholder="Italy, Christmas">
 <label>From (optional)</label><input id="f" type="date" value="${g?.from||''}"><label>To (optional)</label><input id="u" type="date" value="${g?.to||''}">
 <p style="margin-top:10px"><small>With dates, expenses in that period are tagged for you, except recurring payments and Home & Bills. You can add or remove the tag on any expense.</small></p>
 <button class="p" id="ok">Save</button>${g?'<button class="g x" id="del">Delete tag</button>':''}`);
 $('#ok').onclick=()=>{const name=$('#n').value.trim(),from=$('#f').value,to=$('#u').value||from;
  if(!name||(S.tags||[]).some(x=>x!==g&&x.name===name))return alert('Choose a new name.');
  if(from&&to<from)return alert('The end date is before the start date.');
  S.tags=S.tags||[];if(g){S.tx.forEach(t=>{if(t.tag===g.name)t.tag=name});Object.assign(g,{name,from,to})}else S.tags.push({name,from,to});
  S.tx.forEach(autoTag);save();viewTag(name)};
 if(g)$('#del').onclick=()=>{if(confirm('Delete this tag? The expenses stay.')){S.tx.forEach(t=>{if(t.tag===g.name)delete t.tag});S.tags=S.tags.filter(x=>x!==g);save();close()}};
}
function viewTag(name){
 const g=S.tags.find(x=>x.name===name),r=S.tx.filter(t=>t.tag===name&&t.type==='expense').sort((a,b)=>b.date.localeCompare(a.date));
 const total=r.reduce((s,t)=>s+val(t),0),by={};r.forEach(t=>by[t.cat]=(by[t.cat]||0)+val(t));
 const days=g.from?Math.round((new Date(g.to||g.from)-new Date(g.from))/864e5)+1:0;
 sheet(esc(name),`<div class="amt" style="font-size:30px">${gbp(total)}</div><small>${r.length} expenses${days?` · ${days} days · ${gbp(total/days)} a day`:''}</small>
 <button class="g" id="ed">Edit name or dates</button>${r.length?`<h2>By category</h2>${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="row" style="cursor:default"><span>${esc(c)}</span><span class="amt">${gbp(v)}</span></div>`).join('')}<h2>Expenses</h2>${r.map(txRow).join('')}`:'<p><small>Nothing yet. Choose this tag when you add an expense.</small></p>'}`);
 $('#ed').onclick=()=>editTag(g);
}
function newPot(){
 sheet('New pot or account',`<label>Name</label><input id="n" placeholder="Summer holiday"><label>Kind</label><select id="k">${opts(TYPES,'pot')}</select>
 <label>Currency</label><select id="u">${opts([['GBP','£ Pounds'],['EUR','€ Euros']],'GBP')}</select><label>Target (optional)</label><input id="t" inputmode="decimal">
 <label>Starting amount (optional)</label><input id="s" inputmode="decimal"><label>Where does it come from?</label><select id="f">${opts([['','Already there'],...S.accounts.map(a=>[a.id,'Move from '+a.name])],'')}</select><button class="p" id="ok">Create</button>`);
 $('#ok').onclick=()=>{const name=$('#n').value.trim();if(!name)return alert('Give it a name.');const s=num($('#s').value)||0,f=$('#f').value,type=$('#k').value;
  const a={id:uid(),name,type,cur:$('#u').value,include:type==='current'||type==='card',opening:f?0:s,target:num($('#t').value)};S.accounts.push(a);
  if(f&&s)S.tx.push(withFx({id:uid(),type:'transfer',acc:f,to:a.id,amt:conv(s,a.cur,curOf(f)),amt2:curOf(f)===a.cur?undefined:s,cat:'Transfer',desc:'Start '+name,date:today()}));save();close()};
}
function viewAcc(a){
 const r=S.tx.filter(t=>t.acc===a.id||t.to===a.id).sort((x,y)=>y.date.localeCompare(x.date)).slice(0,15);
 sheet(esc(a.name),`<div class="hero"><small>Balance</small><b>${money(bal(a),a.cur)}</b></div>
 <button class="p" id="in" style="margin:0">Add money</button><button class="g" id="out">Take money out</button>
 <label>Name</label><input id="n" value="${esc(a.name)}"><label>Kind</label><select id="k">${opts(TYPES,a.type)}</select><label>Target (${a.cur==='EUR'?'€':'£'}, optional)</label><input id="t" inputmode="decimal" value="${a.target??''}">
 <label>Real balance today (${a.cur==='EUR'?'€':'£'}), if different</label><input id="s" inputmode="decimal" placeholder="${bal(a)}">
 <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="i" ${a.include?'checked':''}> Count as spending money</label>
 ${a.type==='card'||a.type==='pension'?'':`<label>Fixed interest, % a year, paid monthly (empty = none)</label><input id="ir" inputmode="decimal" value="${a.rate??''}">`}
 <button class="g" id="mr">Add a regular payment into this</button>
 <label>Round up payments into</label><select id="ru2">${opts([['','Off'],...S.accounts.filter(x=>x!==a).map(x=>[x.id,x.name])],a.roundTo||'')}</select>
 <button class="g" id="ok">Save changes</button><button class="g x" id="del">Delete</button>${r.length?`<h2>Recent</h2>${r.map(txRow).join('')}`:''}`);
 const other=S.accounts.find(x=>x.id!==a.id&&x.type==='current')?.id||a.id;
 $('#in').onclick=()=>editTx(null,{type:'transfer',acc:other,to:a.id,cat:'Transfer'});
 $('#out').onclick=()=>editTx(null,{type:'transfer',acc:a.id,to:other,cat:'Transfer'});
 $('#ok').onclick=()=>{a.name=$('#n').value.trim()||a.name;a.type=$('#k').value;if(a.type==='pension')$('#i').checked=false;a.target=num($('#t').value);a.include=$('#i').checked;a.roundTo=$('#ru2').value;const rt=$('#ir')?num($('#ir').value):null;if(rt>0){if(!a.rate)a.intNext=today().slice(0,7);a.rate=rt}else{delete a.rate;delete a.intNext}const v=num($('#s').value);if(v!=null)a.opening=Math.round((a.opening+v-bal(a))*100)/100;save();post();close()};
 $('#mr').onclick=()=>editRec(null,{type:'transfer',acc:other,to:a.id,cat:'Transfer',desc:'Into '+a.name});
 $('#del').onclick=()=>{if(S.tx.some(t=>t.acc===a.id||t.to===a.id))return alert('This one has entries, so it cannot be deleted. Move the money out and rename it instead.');
  if(S.accounts.length>1&&confirm('Delete '+a.name+'?')){S.accounts=S.accounts.filter(x=>x!==a);save();close()}};
}
function editRec(r,preset){
 const n=r?{...r}:{desc:'',amt:'',type:'expense',every:1,next:today(),auto:true,active:true,acc:S.accounts[0].id,cat:'Home & Bills',...preset};
 let type=n.type;
 const draw=()=>{
  const val=(id,d)=>$('#'+id)?.value??d,chk=(id,d)=>$('#'+id)?.checked??d;
  const v={n:val('n',n.desc),v:val('v',n.amt),a:val('a',n.acc),to:val('to',n.to),c:val('c',n.cat),e:val('e',n.every),next:val('next',n.next),auto:chk('auto',n.auto),on:chk('on',n.active)};
  sheet(r?'Edit recurring':'New recurring',`<div class="seg">${[['expense','Payment'],['income','Money in'],['transfer','Transfer'],...((S.debts||[]).length?[['debt','Debt']]:[])].map(([k,l])=>`<button data-type="${k}" class="${type===k?'on':''}">${l}</button>`).join('')}</div>
  <label>Description</label><input id="n" value="${esc(v.n)}"><label>Amount (£)</label><input id="v" inputmode="decimal" value="${esc(v.v)}">
  <label>${type==='transfer'?'From':type==='income'?'Paid into':'Taken from'}</label><select id="a">${accOpts(v.a)}</select>
  ${type==='transfer'?`<label>To</label><select id="to">${accOpts(v.to)}</select>`:''}
  ${type==='debt'?`<label>Which debt</label><select id="debt">${opts(S.debts.map(d=>[d.id,d.name]),val('debt',n.debt))}</select>`:`<label>Category</label><select id="c">${catOpts(v.c,type==='expense'?['expense']:type==='income'?['income']:['transfer','saving'])}</select>`}
  <label>Repeats</label><select id="e">${opts([1,2,3,4,5,6,7,8,9,10,11,12,18,24].map(k=>[String(k),freq(k)]),String(v.e))}</select>
  <label>Next date</label><input id="next" type="date" value="${esc(v.next)}">
  <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="auto" ${v.auto?'checked':''}> Take it from the account automatically on that date</label>
  <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="on" ${v.on?'checked':''}> Active (untick to pause)</label>
  <button class="p" id="ok">Save</button>${r?'<button class="g" id="now">Record a payment today</button><button class="g x" id="del">Delete</button>':''}`);
  $$('[data-type]').forEach(b=>b.onclick=()=>{type=b.dataset.type;draw()});
  $('#ok').onclick=()=>{const amt=num($('#v').value),desc=$('#n').value.trim(),next=$('#next').value,auto=$('#auto').checked,active=$('#on').checked;
   if(!amt||amt<0||!desc)return alert('Enter a description and amount.');
   if(active&&!next)return alert('Pick the next date.');
   if(active&&auto&&next<today()&&next!==n.next)return alert('Pick today or a later date.');
   const o={...n,id:n.id||uid(),type,desc,amt,acc:$('#a').value,cat:type==='debt'?'Debt repayment':$('#c').value,every:+$('#e').value,next,day:next?+next.slice(8):n.day,auto,active};
   if(next===n.next&&n.day)o.day=n.day;
   if(type==='transfer'){o.to=$('#to').value;if(o.to===o.acc)return alert('Pick two different accounts.')}else delete o.to;
   delete o.freq;if(type==='debt')o.debt=$('#debt').value;else delete o.debt;if(r)S.recurring[S.recurring.findIndex(x=>x.id===r.id)]=o;else S.recurring.push(o);
   save();post();close()};
  if(r){$('#del').onclick=()=>{if(confirm('Delete? Entries already recorded stay.')){S.recurring=S.recurring.filter(x=>x.id!==r.id);save();close()}};
   $('#now').onclick=()=>{if(!confirm(`Record ${money(r.amt,curOf(r.acc))} today?`))return;record(r,today());const x=S.recurring.find(x=>x.id===r.id);if(x.next)x.next=addMonths(x.next,x.every,x.day);save();close()}}
 };
 D.innerHTML='';draw();
}
function settings(){
 sheet('Settings',`<button class="p" data-do="import">Import bank statement (CSV)</button><button class="g" data-do="backup">Back up to Files / iCloud Drive</button><button class="g" data-do="load">Restore a backup or data file</button><button class="g x" data-do="erase">Erase everything on this device</button><label>Exchange rate: euros for £1</label><input id="rate" inputmode="decimal" value="${rate()}">
 <p style="margin-top:12px"><small>${S.tx.length} entries. Last backup: ${S.backup?new Date(S.backup).toLocaleDateString('en-GB'):'never'}.</small></p>`);
 $('#rate').onchange=e=>{const v=parseFloat(e.target.value.replace(',','.'));if(v>0){S.rate=v;save();render()}else e.target.value=rate()};
}
async function backup(){
 const now=Date.now(),file=new File([JSON.stringify({...S,backup:now})],`wallet-backup-${today()}.json`,{type:'application/json'});
 try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});
  else{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click()}
  S.backup=now;save();S.changed=now;localStorage.setItem(KEY,JSON.stringify(S));if(D.open)D.close();render()}catch(e){}
}
function pick(accept,fn){const f=$('#file');f.accept=accept;f.value='';f.onchange=()=>{const x=f.files[0];if(x)x.text().then(fn).catch(e=>alert('Could not read that file: '+e.message))};f.click()}
function load(text){
 const d=JSON.parse(text);if(!d.accounts||!d.tx||!d.categories)throw Error('not a Wallet file');
 if(S&&!confirm('Replace everything on this device with this file?'))return;
 S=d;S.seen=S.seen||[];save();post();if(D.open)D.close();tab='home';render();
}
/* ---------- CSV import ---------- */
function csv(text){const rows=[];let r=[],c='',quote=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(quote){if(ch==='"'){if(text[i+1]==='"'){c+='"';i++}else quote=false}else c+=ch}
  else if(ch==='"')quote=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'){r.push(c);rows.push(r);r=[];c=''}else if(ch!=='\r')c+=ch}
 if(c||r.length){r.push(c);rows.push(r)}return rows}
function pdate(s){s=s.trim();let m;if(m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);const d=new Date(s);return isNaN(d)?null:iso(d)}
const merchant=s=>s.toLowerCase().replace(/ - [^ ]*\d[^ ]*$/,'').trim();
function learn(t){if(t.type==='debt'){const m=t.desc.toLowerCase();if(!m)return;S.rules=S.rules.filter(r=>r.match!==m);S.rules.unshift({match:m,exact:true,type:'debt',debt:t.debt,cat:t.cat,dir:'out'});return}const match=merchant(t.desc);S.rules=S.rules.filter(r=>r.match!==match);S.rules.unshift({match,cat:t.cat,type:t.type,to:t.to,from:t.type==='transfer'&&t.acc,dir:t.dir})}
function classify(desc,signed,account){
 const d=desc.toLowerCase(),dir=signed<0?'out':'in';
 const rule=S.rules.find(r=>(!r.dir||r.dir===dir)&&(r.exact?d===r.match:d.includes(r.match)));
 if(rule?.type==='debt'&&dir==='out'&&debtOf(rule.debt))return {type:'debt',debt:rule.debt,acc:account,cat:'Debt repayment'};
 if(rule&&rule.type!=='debt'){if(rule.type==='transfer'&&rule.to){const other=dir==='out'?rule.to:(rule.from||rule.to);if(other!==account&&acc(other))return dir==='out'?{type:'transfer',acc:account,to:other,cat:rule.cat}:{type:'transfer',acc:other,to:account,cat:rule.cat}}
  else if(rule.type!=='transfer')return rule.type==='income'&&dir==='out'?{type:'expense',acc:account,cat:'Other / Fees',unsure:true}:{type:dir==='in'&&rule.type==='expense'?'expense':rule.type,acc:account,cat:rule.cat,refund:dir==='in'&&rule.type==='expense'}}
 return {type:dir==='out'?'expense':'income',acc:account,cat:dir==='out'?'Other / Fees':'Other income',unsure:true}}
function parseStatement(text,account,flip){
 const rows=csv(text),h=rows.findIndex(r=>r.some(c=>/^(completed |started |transaction )?date$/i.test(c.trim()))&&r.some(c=>/amount/i.test(c)));
 if(h<0)throw Error('I need a header row with Date and Amount columns.');
 const head=rows[h].map(c=>c.trim().toLowerCase()),col=re=>head.findIndex(c=>re.test(c));
 const iD=[/^date$/,/^completed date$/,/^started date$/,/^transaction date$/].map(col).find(i=>i>=0),iC=col(/^currency$/),iS=col(/^state$/),iF=col(/^fee$/),iA=col(/^amount/),iX=col(/description|merchant|payee|reference/),iT=col(/^time$/),iB=col(/^balance$/),n={},out=[];
 for(const r of rows.slice(h+1)){if(iC>=0&&r[iC]&&r[iC].trim()!==curOf(account))continue;if(iS>=0&&!/completed/i.test(r[iS]||''))continue;
  const date=pdate((r[iD]||'').split(' ').length===2&&/:/.test(r[iD])?r[iD].split(' ')[0]:r[iD]||'');let raw=num(r[iA]||'');if(raw!=null&&iF>=0)raw=r2(raw-(num(r[iF])||0));if(!date||raw==null||raw===0)continue;
  const signed=flip?-raw:raw,desc=(r[iX]||'').replace(/&amp;/g,'&').trim();
  let key=iB>=0?`${account}|${date}|${r[iT]||''}|${signed}|${num(r[iB])}`:`${account}|${date}|${desc}|${signed}`;
  if(iB<0){n[key]=(n[key]||0)+1;key+='|'+n[key]}
  const c=classify(desc,signed,account);
  out.push({id:uid(),...c,amt:c.refund?-Math.abs(signed):Math.abs(signed),desc,date,dir:signed<0?'out':'in',key,balance:iB>=0?num(r[iB]):null,time:r[iT]||''})}
 return out}
function mergeInfo(items){const known=new Set([...S.tx.map(t=>t.key).filter(Boolean),...S.seen]),used=new Set();
 return items.map(x=>{if(known.has(x.key))return{...x,dup:true};
  const est=x.dir==='in'&&/interest/i.test(x.desc)&&S.tx.find(t=>t.intFor&&!t.key&&!used.has(t.id)&&t.acc===x.acc&&Math.abs(new Date(t.date)-new Date(x.date))<=5*864e5);
  if(est){used.add(est.id);return{...x,match:est.id}}
  const m=S.tx.find(t=>!t.key&&!t.h&&!used.has(t.id)&&Math.abs(t.amt)===Math.abs(x.amt)&&(t.acc===x.acc||(t.to&&t.to===x.to))&&Math.abs(new Date(t.date)-new Date(x.date))<=3*864e5);
  if(m){used.add(m.id);return{...x,match:m.id}}return{...x,old:x.date<S.cutover}})}
function importStart(){
 sheet('Import statement',`<label>Which account is this statement for?</label><select id="a">${accOpts(S.accounts[0].id)}</select>
 <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="flip"> Purchases are shown as positive numbers (some credit cards)</label><button class="p" id="ok">Choose CSV file</button>`);
 $('#ok').onclick=()=>{const a=$('#a').value,flip=$('#flip').checked;pick('.csv,text/csv',t=>review(mergeInfo(parseStatement(t,a,flip)),a))};
}
function review(items,account){
 const fresh=items.filter(x=>!x.dup&&!x.match),dups=items.filter(x=>x.dup).length,matched=items.filter(x=>x.match);
 const debtOpts=x=>x.type==='income'?'':(S.debts||[]).map(d=>`<option value="debt:${d.id}" ${x.debt===d.id?'selected':''}>Debt: ${esc(d.name)}</option>`).join('');
 const kinds=x=>x.type==='transfer'?['transfer','saving']:x.type==='income'?['income','adjust']:['expense'];
 sheet('Check before adding',`<p><small>${items.length} rows: ${fresh.length} new, ${dups} already imported, ${matched.length} match entries you typed.${fresh.some(x=>x.old)?' Unticked rows are from before your starting date.':''}</small></p>
 ${fresh.map((x,i)=>`<div class="row" style="cursor:default"><input type="checkbox" data-i="${i}" ${x.old?'':'checked'}><div><div style="display:flex;justify-content:space-between;gap:8px"><span class="t">${esc(x.desc)}</span><span class="amt ${x.dir==='in'?'good':''}">${x.dir==='in'?'+':'−'}${money(Math.abs(x.amt),curOf(account))}</span></div>
 <small class="${x.unsure?'bad':''}">${x.date}${x.type==='transfer'?' · move '+esc(acc(x.acc).name)+' → '+esc(acc(x.to).name):''}${x.unsure?' · please check':''}</small>${x.type==='transfer'?'':`<select data-c="${i}">${catOpts(x.cat,x.type==='debt'?['expense']:kinds(x))}${debtOpts(x)}</select>`}</div></div>`).join('')}
 <button class="p" id="ok">Add ticked rows</button>`);
 $('#ok').onclick=()=>{
  $$('[data-c]').forEach(s=>{const x=fresh[s.dataset.c],v=s.value;if(v.startsWith('debt:')){if(x.debt!==v.slice(5)){Object.assign(x,{type:'debt',debt:v.slice(5),cat:'Debt repayment'});learn(x)}}else if(v!==x.cat){if(x.type==='debt'){x.type='expense';delete x.debt}x.cat=v;learn(x)}});
  const chosen=$$('[data-i]').filter(c=>c.checked).map(c=>fresh[c.dataset.i]);
  for(const x of chosen){const{unsure,refund,old,balance,time,...t}=x;if(old)t.h=true;S.tx.push(autoTag(withFx(t)))}
  for(const x of matched){const t=S.tx.find(t=>t.id===x.match);if(t){t.key=x.key;if(t.intFor)t.amt=Math.abs(x.amt)}}
  save();
  const withBal=items.filter(x=>x.balance!=null);let note='';
  if(withBal.length){const last=withBal.reduce((a,b)=>(b.date+b.time)>=(a.date+a.time)?b:a),a=acc(account),now=bal(a);
   if(Math.abs(now-last.balance)>.009&&confirm(`Your statement ends at ${money(last.balance,a.cur)} but the app shows ${money(now,a.cur)} for ${a.name}. Use the statement balance?`)){a.opening=Math.round((a.opening+last.balance-now)*100)/100;save()}}
  close();alert(`Added ${chosen.length} entries.`+note)};
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-do],[data-tab],[data-tx],[data-cat],[data-acc],[data-rec],[data-editrec],[data-tag]');if(!el)return;const x=el.dataset;
 if(x.tab){tab=x.tab;render();scrollTo(0,0)}
 else if(x.tx)editTx(S.tx.find(t=>t.id===x.tx));
 else if(x.cat)viewCat(cat(x.cat));
 else if(x.acc)viewAcc(acc(x.acc));
  else if(x.tag)viewTag(x.tag);
 else if(x.editrec)editRec(S.recurring.find(r=>r.id===x.editrec));
 else({add:()=>editTx(),close,settings,newrec:()=>editRec(),newtag:()=>editTag(),newpot:newPot,newcat:()=>editCat(),backup,import:importStart,
  load:()=>pick('.json,application/json',load),empty:()=>{S=blank();save();render()},
  erase:()=>{if(confirm('Erase all Wallet data on this device? Back up first.')){localStorage.removeItem(KEY);S=null;D.close();render()}},
  prev:()=>shift(-1),next:()=>shift(1)})[x.do]?.()});
function shift(n){const [y,m]=month.split('-').map(Number);month=iso(new Date(y,m-1+n,1)).slice(0,7);render()}
const F=n=>gbp(n),V=t=>val(t),B=a=>inGBP(a),FX=r=>conv(r.amt,curOf(r.acc),'GBP'),SYM='£';
const PAL=['#0f766e','#f59e0b','#6366f1','#ef4444','#14b8a6','#a855f7','#84cc16','#0ea5e9','#f97316','#64748b'];
/* ---------- wealth, debts, forecast ---------- */
let seg='overview';
const EVERY=a=>['current','card'].includes(a.type),SAVE=a=>['pot','reserve','investment'].includes(a.type),PENS=a=>a.type==='pension';
const sum=(list,f)=>list.reduce((s,x)=>s+f(x),0);
const TYPES=[['current','Everyday account'],['card','Credit card'],['pot','Pot'],['reserve','Savings account'],['investment','Investment'],['pension','Pension (locked)']];
function pie(title,items,empty){
 const pos=items.filter(i=>i.v>0.004).sort((a,b)=>b.v-a.v),total=sum(pos,i=>i.v),neg=items.filter(i=>i.v<-0.004);
 let at=0;const slices=pos.map((i,k)=>{const p=i.v/total*100,c=`<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${PAL[k%PAL.length]}" stroke-width="10" stroke-dasharray="${p} ${100-p}" stroke-dashoffset="${25-at}"/>`;at+=p;return c}).join('');
 return `<h2>${title}</h2><div class="card pie">${total?`<svg viewBox="0 0 42 42" role="img" aria-label="${title}">${slices}</svg><div class="amt total">${F(total)}</div>${pos.map((i,k)=>`<div class="leg"><i style="background:${PAL[k%PAL.length]}"></i><span>${esc(i.n)}</span><small>${Math.round(i.v/total*100)}%</small><b class="amt">${F(i.v)}</b></div>`).join('')}`:`<div class="row"><small>${empty}</small></div>`}${neg.length?`<p class="note"><small>Not in the chart (below zero): ${neg.map(i=>esc(i.n)+' '+F(i.v)).join(', ')}</small></p>`:''}</div>`}
const slices=f=>S.accounts.filter(f).map(a=>({n:a.name,v:B(a)}));
function overview(){
 const e=sum(S.accounts.filter(EVERY),B),s=sum(S.accounts.filter(SAVE),B),p=sum(S.accounts.filter(PENS),B),d=sum(S.debts||[],x=>owedNow(x));
 return `<div class="hero"><small>Available wealth (without pension)</small><b>${F(e+s)}</b><small>Everyday ${F(e)} · Savings and investments ${F(s)}</small></div>
 <div class="card"><div class="row" style="cursor:default"><div>Pension<br><small>Locked, kept separate</small></div><span class="amt">${F(p)}</span></div><div class="row" data-seg="debts"><div>Debts<br><small>Tap to manage</small></div><span class="amt ${d?'bad':''}">${F(d)}</span></div></div>
 ${pie('Entire wealth',slices(a=>!PENS(a)),'No balances yet.')}${pie('Everyday accounts',slices(EVERY),'No money in everyday accounts.')}${pie('Savings and investments',slices(SAVE),'No savings yet.')}${S.accounts.some(PENS)?pie('Pension',slices(PENS),'Nothing yet.'):''}`}
/* debts: interest builds up daily, is added to the balance monthly and is covered first by each payment */
const debtOf=id=>(S.debts||[]).find(d=>d.id===id);
const linkOf=d=>S.recurring.find(r=>r.type==='debt'&&r.debt===d.id&&r.active);
const nextDay=s=>{const x=new Date(s+'T12:00');x.setDate(x.getDate()+1);return iso(x)};
const paymentsOf=d=>S.tx.filter(t=>t.type==='debt'&&t.debt===d.id);
function owedOn(d,date){const pays={};for(const t of paymentsOf(d))if(t.date>d.updated||(t.date===d.updated&&(t.ts||0)>(d.set||0)))pays[t.date]=(pays[t.date]||0)+V(t);
 let P=d.owed,I=0,charged=0,day=d.updated;const r=(d.rate||0)/36500;
 if(pays[day])P=Math.max(0,P-pays[day]);
 for(let k=0;day<date&&k<20000;k++){day=nextDay(day);const i=P*r;I+=i;charged+=i;if(pays[day]){P=Math.max(0,P+I-pays[day]);I=0}else if(day.endsWith('-01')){P+=I;I=0}}
 return {owed:r2(P+I),charged:r2(charged)}}
const owedNow=d=>owedOn(d,today()).owed;
function schedule(d){const link=linkOf(d),every=link?link.every:1,pay=link?link.amt:d.monthly,r=(d.rate||0)/36500;
 let P=owedNow(d),I=0,day=today(),next=link?.next,dom=link?.day||+d.updated.slice(8);if(!next)next=addMonths(day.slice(0,8)+'01',1,dom);
 const byMonth={},years=[],points=[P];let interest=0,y=null,end=null;
 if(P<=0.005)end=day; else if(pay>0)for(let k=0;k<18300&&!end;k++){day=nextDay(day);const yr=day.slice(0,4);
  if(!y||y.year!==yr){y={year:yr,paid:0,interest:0,end:P+I};years.push(y)}
  const i=P*r;I+=i;interest+=i;y.interest+=i;
  if(day>=next){const p=Math.min(pay,P+I);P=P+I-p;I=0;y.paid+=p;byMonth[day.slice(0,7)]=(byMonth[day.slice(0,7)]||0)+p;next=addMonths(next,every,dom)}else if(day.endsWith('-01')){P+=I;I=0}
  y.end=P+I;if(day.endsWith('-01'))points.push(P+I);
  if(P+I<=0.005){end=day;points.push(0)}
  if(P>d.owed*3+1000)break}
 return {end,interest,years,points,byMonth,pay,every,link}}
const mShort=s=>new Date(s+'T12:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
function finish(d,s){if(owedNow(d)<=0.005)return 'Paid off';if(!s.pay)return 'Add a payment to see when it ends';if(!s.end)return 'These payments do not clear it';return 'Finished in '+mShort(s.end)}
function curve(points,label){if(points.length<2)return '';const hi=Math.max(...points,1),n=points.length-1,x=i=>8+i/n*284,y=v=>108-v/hi*100,first=new Date().getFullYear(),last=first+Math.floor((new Date().getMonth()+n)/12);
 return `<svg viewBox="0 0 300 126" class="line" role="img" aria-label="${label}"><line x1="8" x2="292" y1="108" y2="108" stroke="var(--line)"/><polyline fill="none" stroke="var(--acc)" stroke-width="3" points="${points.map((v,i)=>x(i)+','+y(v)).join(' ')}"/><text x="8" y="122" font-size="10" fill="var(--mute)">${first}</text><text x="292" y="122" font-size="10" text-anchor="end" fill="var(--mute)">${last}</text></svg>`}
function debts(){const l=S.debts||[],info=l.map(d=>({d,s:schedule(d),now:owedNow(d)}));
 const total=sum(info,x=>x.now),open=info.filter(x=>x.now>0.005),free=open.length&&open.every(x=>x.s.end)?open.map(x=>x.s.end).sort().pop():null;
 const len=Math.max(0,...info.map(x=>x.s.points.length)),all=Array.from({length:len},(_,i)=>sum(info,x=>x.s.end||i<x.s.points.length?(x.s.points[i]||0):x.s.points.at(-1)));
 return `<div class="hero"><small>Total owed today</small><b>${F(total)}</b><small>${free?'Debt free in '+mShort(free):open.length?'Add payments to see when you will be debt free':''}</small></div>
 ${free&&info.length>1?`<div class="card"><p class="note"><small>All debts over the years</small></p>${curve(all,'All debts over the years')}</div>`:''}
 ${info.map(({d,s,now})=>`<div class="card"><div class="row" data-debt="${d.id}"><div><div style="display:flex;justify-content:space-between;gap:8px"><span class="t">${esc(d.name)}</span><span class="amt">${F(now)}</span></div>${d.original?bar(d.original-now,d.original).replace('over','')+`<small>${Math.max(0,Math.round((1-now/d.original)*100))}% paid of ${F(d.original)}</small><br>`:''}<small>${s.pay?F(s.pay)+(s.every===1?' a month':' every '+s.every+' months'):'No payment set'}${d.rate?' · '+d.rate+'% · +'+F(now*d.rate/36500)+' a day':''}</small><br><small>${finish(d,s)}</small></div></div></div>`).join('')}
 <button class="p" data-do="newdebt">+ Add a debt</button><p class="note"><small>Estimates: daily interest at the rate you enter, unchanged to the end. Check against your lender's statement now and then and update the total.</small></p>`}
function viewDebt(d){const s=schedule(d),o=owedOn(d,today()),paid=paymentsOf(d).sort((a,b)=>b.date.localeCompare(a.date));
 sheet(esc(d.name),`<div class="hero"><small>Owed today</small><b>${F(o.owed)}</b><small>${finish(d,s)}</small></div>
 <div class="card"><div class="row" style="cursor:default"><span>Set by you on ${nice(d.updated)}</span><span class="amt">${F(d.owed)}</span></div><div class="row" style="cursor:default"><span>Interest added since</span><span class="amt">${F(o.charged)}</span></div>${s.end&&o.owed>0?`<div class="row" style="cursor:default"><span>Interest still to pay</span><span class="amt">${F(s.interest)}</span></div>`:''}${d.date?`<div class="row" style="cursor:default"><span>Key date</span><span>${nice(d.date)}</span></div>`:''}</div>
 <button class="p" id="ed">Update total or payment</button><button class="g" id="extra">Record an extra payment</button><button class="g" id="past">Move past payments here</button>
 ${s.years.length?`<h2>Over the years</h2>${curve(s.points,'Balance over the years')}<div class="card">${s.years.map(y=>`<div class="row" style="cursor:default"><div>${y.year}<br><small>Paid ${F(y.paid)} · Interest ${F(y.interest)}</small></div><span class="amt">${F(y.end)}<br><small>left</small></span></div>`).join('')}</div>`:''}
 <h2>Payments made</h2>${paid.slice(0,60).map(txRow).join('')||'<small>None recorded yet.</small>'}`);
 $('#ed').onclick=()=>editDebt(d);$('#extra').onclick=()=>editTx(null,{type:'debt',debt:d.id,desc:d.name,amt:''});$('#past').onclick=()=>pastPayments(d)}
function pastPayments(d){const pay=linkOf(d)?.amt||d.monthly||0;
 const list=S.tx.filter(t=>t.type==='expense'&&pay&&Math.abs(t.amt-pay)<=pay*0.2).sort((a,b)=>b.date.localeCompare(a.date));
 sheet('Past payments',`<p><small>Ticked entries become debt repayments: they leave your categories and budgets and appear under ${esc(d.name)}. Balances do not change.</small></p>${list.map((t,i)=>`<div class="row" style="cursor:default"><input type="checkbox" data-pp="${i}" ${Math.abs(t.amt-pay)<=pay*0.015?'checked':''}><div style="flex:1"><span class="t">${esc(t.desc||t.cat)}</span><small>${t.nd?mName(t.date.slice(0,7)):nice(t.date)} · ${esc(t.cat)}</small></div><span class="amt">${F(V(t))}</span></div>`).join('')||'<small>No similar payments found.</small>'}<button class="p" id="ok">${list.length?'Move ticked entries':'Done'}</button>`);
 $('#ok').onclick=()=>{$$('[data-pp]').filter(x=>x.checked).forEach(x=>{const t=list[x.dataset.pp];Object.assign(t,{type:'debt',debt:d.id,cat:'Debt repayment'});delete t.tag;if(t.key)learn(t)});save();close();viewDebt(d)}}
function editDebt(d){
 const link=d&&linkOf(d),f=(id,label,v)=>`<label>${label}</label><input id="${id}" inputmode="decimal" value="${v??''}">`;
 const free=S.recurring.filter(r=>r.type==='expense'||(r.type==='debt'&&d&&r.debt===d.id));
 sheet(d?esc(d.name):'New debt',`<label>Name</label><input id="n" value="${esc(d?.name)}" placeholder="Car, mortgage">${f('o',`Total still owed today (${SYM})`,d?owedNow(d):'')}${f('r','Interest rate, % a year (0 if your total already includes all interest)',d?.rate)}${f('g',`Original amount (${SYM}, optional)`,d?.original)}
 <h2>Monthly payment</h2><label>Use a recurring payment you already have</label><select id="use">${opts([['','No, set it here'],...free.map(r=>[r.id,r.desc+' · '+F(r.amt)])],link?.id||'')}</select>
 ${f('mp',`Amount (${SYM})`,link?.amt??d?.monthly)}<label>Taken from</label><select id="from">${opts([['','Do not take it automatically'],...S.accounts.map(a=>[a.id,a.name])],link?.acc||'')}</select><label>Next payment date</label><input id="nx" type="date" value="${link?.next||''}">
 <label>Key date, such as the end of a fixed rate (optional)</label><input id="k" type="date" value="${d?.date||''}"><button class="p" id="ok">Save</button>${d?'<button class="g x" id="del">Delete</button>':''}`);
 $('#use').onchange=()=>{const r=S.recurring.find(r=>r.id===$('#use').value);if(r){$('#mp').value=r.amt;$('#from').value=r.acc;$('#nx').value=r.next||''}};
 $('#ok').onclick=()=>{const name=$('#n').value.trim(),owed=num($('#o').value),monthly=num($('#mp').value),from=$('#from').value,nx=$('#nx').value,use=$('#use').value;
  if(!name||owed==null)return alert('Enter a name and the amount still owed.');
  if(from&&(!monthly||!nx))return alert('Enter the payment amount and next date.');
  if(from&&nx<today()&&nx!==link?.next)return alert('The next payment date must be today or later.');
  const same=d&&Math.abs(owed-owedNow(d))<0.005;
  const o={id:d?.id||uid(),name,original:num($('#g').value),monthly,rate:num($('#r').value),date:$('#k').value,
   owed:same&&num($('#r').value)===d.rate?d.owed:owed,updated:same&&num($('#r').value)===d.rate?d.updated:today(),set:same&&num($('#r').value)===d.rate?d.set:Date.now()};
  S.debts=S.debts||[];if(d)S.debts[S.debts.indexOf(d)]=o;else S.debts.push(o);
  let rec=S.recurring.find(r=>r.id===use)||(link&&!use?link:null),lower=null;
  if(from&&!rec)rec=S.recurring.find(r=>r.type==='expense'&&r.active&&Math.abs(r.amt-monthly)<0.01)||null;
  if(from){if(!rec){rec={id:uid(),every:1,auto:true};S.recurring.push(rec)}
   if(rec.type==='expense'){const c=S.categories.find(c=>c.name===rec.cat);if(c?.budget)lower={c,by:rec.amt/(rec.every||1)}}
   if(link&&link!==rec)link.active=false;
   Object.assign(rec,{type:'debt',debt:o.id,cat:'Debt repayment',desc:rec.desc||name,amt:monthly,acc:from,next:nx,day:nx===rec.next&&rec.day?rec.day:+nx.slice(8),active:true,auto:true})}
  else if(link)link.active=false;
  if(lower){const n=Math.max(0,Math.round(lower.c.budget-lower.by));if(confirm(`This payment is no longer part of ${lower.c.name}. Lower that budget from ${F(lower.c.budget)} to ${F(n)}?`))lower.c.budget=n}
  save();post();close();if(!link&&from)pastPayments(o);else viewDebt(o)};
 if(d)$('#del').onclick=()=>{if(confirm('Delete '+d.name+'? Its automatic payment is paused.')){S.debts=S.debts.filter(x=>x!==d);S.recurring.forEach(r=>{if(r.debt===d.id)r.active=false});save();close()}};
}
/* savings planner: a what-if that changes nothing in the accounts */
function planner(){S.plan=S.plan||{months:{}};
 const saving=S.accounts.filter(SAVE),have=r2(sum(saving,B)),avg=S.plan.yield??(have>0?r2(sum(saving,a=>Math.max(0,B(a))*(a.rate||0))/have):0);
 const c={start:have,rate:avg,years:5,monthly:200,target:null,...S.plan.calc};
 const f=(id,l,v)=>`<label>${l}</label><input id="${id}" inputmode="decimal" value="${v??''}">`;
 sheet('Savings planner',`<p><small>A what-if only. Your accounts and forecast stay as they are.</small></p>${f('cs',`Starting amount (${SYM})`,c.start)}${f('cm',`You save each month (${SYM})`,c.monthly)}${f('cr','Average interest, % a year',c.rate)}${f('cy','Over how many years',c.years)}${f('ct',`Target (${SYM}, optional)`,c.target)}<div id="res"></div>`);
 const calc=()=>{const start=num($('#cs').value)||0,monthly=num($('#cm').value)||0,rate=num($('#cr').value)||0,years=Math.min(50,num($('#cy').value)||0),target=num($('#ct').value),n=Math.round(years*12),i=rate/1200;
  S.plan.calc={start,monthly,rate,years,target};save();
  if(n<1){$('#res').innerHTML='';return}
  const grow=k=>start*Math.pow(1+i,k),unit=k=>i?(Math.pow(1+i,k)-1)/i:k,at=(k,m)=>grow(k)+m*unit(k),end=at(n,monthly),need=target?Math.ceil(Math.max(0,(target-grow(n))/unit(n))*100)/100:null;
  const rows=[];for(let k=12;k<n+12;k+=12){const m=Math.min(k,n);rows.push(`<div class="row" style="cursor:default"><div>After ${m%12?m+' months':m/12+(m===12?' year':' years')}<br><small>Put in ${F(start+monthly*m)} · Interest ${F(at(m,monthly)-start-monthly*m)}</small></div><span class="amt">${F(at(m,monthly))}</span></div>`)}
  $('#res').innerHTML=`<div class="hero" style="margin-top:14px">${target?`<small>To reach ${F(target)} save each month</small><b>${F(need)}</b><small>Saving ${F(monthly)} gets you ${F(end)}</small>`:`<small>You would have</small><b>${F(end)}</b><small>${F(end-start-monthly*n)} of it is interest</small>`}</div><div class="card">${rows.join('')}</div><button class="g" id="mk">Set up ${F(need??monthly)} a month as a recurring transfer</button>`;
  $('#mk').onclick=()=>editRec(null,{type:'transfer',amt:need??monthly,desc:'Monthly saving',cat:'Transfer',acc:S.accounts.find(a=>a.type==='current')?.id||S.accounts[0].id,to:saving[0]?.id})};
 for(const id of ['cs','cm','cr','cy','ct'])$('#'+id).oninput=calc;calc()}
/* what you own */
function netWorth(){const A=S.assets||[],money=sum(S.accounts.filter(a=>!PENS(a)),B),pension=sum(S.accounts.filter(PENS),B),own=sum(A,a=>a.value),owed=sum(S.debts||[],owedNow),net=money+own-owed;
 const row=(n,v,note)=>`<div class="row" style="cursor:default"><div>${n}${note?`<br><small>${note}</small>`:''}</div><span class="amt ${v<0?'bad':''}">${F(v)}</span></div>`;
 return `<div class="hero"><small>Total net worth (without pension)</small><b>${F(net)}</b><small>With pension: ${F(net+pension)}</small></div>
 <div class="card">${row('Money, savings and investments',money)}${row('House, car and other things you own',own)}${row('Debts',-owed)}${row('Pension',pension,'Locked')}</div>
 <h2>Things you own</h2><div class="card">${A.map(a=>{const d=a.debt&&debtOf(a.debt);return `<div class="row" data-asset="${a.id}"><div><span class="t">${esc(a.name)}</span><small>${d?'Yours after '+esc(d.name)+': '+F(a.value-owedNow(d))+' · ':''}Valued ${nice(a.updated)}</small></div><span class="amt">${F(a.value)}</span></div>`}).join('')||'<div class="row"><small>Add your house, car or anything else of value.</small></div>'}</div>
 <button class="p" data-do="newasset">+ Add something you own</button>
 ${pie('What you own',[{n:'Money and investments',v:money},...A.map(a=>({n:a.name,v:a.value}))],'Nothing yet.')}`}
function editAsset(a){sheet(a?esc(a.name):'Something you own',`<label>Name</label><input id="n" value="${esc(a?.name)}" placeholder="House, car"><label>What it is worth today (${SYM})</label><input id="v" inputmode="decimal" value="${a?.value??''}">
 <label>Loan on it (optional)</label><select id="l">${opts([['','None'],...(S.debts||[]).map(d=>[d.id,d.name])],a?.debt||'')}</select><button class="p" id="ok">Save</button>${a?'<button class="g x" id="del">Delete</button>':''}`);
 $('#ok').onclick=()=>{const name=$('#n').value.trim(),value=num($('#v').value);if(!name||value==null)return alert('Enter a name and a value.');
  const o={id:a?.id||uid(),name,value,debt:$('#l').value,updated:today()};S.assets=S.assets||[];if(a)S.assets[S.assets.indexOf(a)]=o;else S.assets.push(o);save();close()};
 if(a)$('#del').onclick=()=>{if(confirm('Delete '+a.name+'?')){S.assets=S.assets.filter(x=>x!==a);save();close()}}}
/* category charts */
function topN(items){items.sort((a,b)=>b.v-a.v);return items.length>9?[...items.slice(0,8),{n:'Everything else',v:sum(items.slice(8),x=>x.v)}]:items}
function inside(list){const by={};for(const t of list){const label=(t.desc||t.cat).replace(/ - [^ ]*\d[^ ]*$/,''),k=label.toLowerCase();(by[k]=by[k]||{n:label,v:0}).v+=V(t)}return topN(Object.values(by))}
const categoryPie=()=>pie('Spending by category',topN(S.categories.filter(c=>c.kind==='expense').map(c=>({n:c.name,v:spent(c.name,month)})).filter(x=>x.v)),'Nothing spent this month.');
const debtPaid=m=>sum(S.tx.filter(t=>t.type==='debt'&&t.date.startsWith(m)),V);
function monthsBack(n){const now=new Date();return Array.from({length:n},(_,i)=>iso(new Date(now.getFullYear(),now.getMonth()-n+1+i,1,12)).slice(0,7))}
function saved(m){return sum(S.tx.filter(t=>t.type==='transfer'&&t.date.startsWith(m)),t=>{const a=acc(t.acc),b=acc(t.to);if(!a||!b)return 0;return (SAVE(b)?V(t):0)-(SAVE(a)?V(t):0)})}
function trend(){const ms=monthsBack(6),d=ms.map(m=>({m,i:income(m),s:sum(S.tx.filter(t=>t.type==='expense'&&t.date.startsWith(m)),V),v:saved(m)}));
 const max=Math.max(1,...d.flatMap(x=>[x.i,x.s,x.v])),h=v=>Math.max(0,v)/max*100;
 return `<h2>Last 6 months</h2><div class="card"><div class="cols">${d.map(x=>`<div data-month="${x.m}" class="${x.m===month?'on':''}"><div><i style="height:${h(x.i)}%;background:var(--good)"></i><i style="height:${h(x.s)}%;background:var(--acc)"></i><i style="height:${h(x.v)}%;background:#8b8fd8"></i></div><small>${new Date(x.m+'-15').toLocaleDateString('en-GB',{month:'short'})}</small></div>`).join('')}</div>
 <p class="note"><small><i class="dot" style="background:var(--good)"></i>Income <i class="dot" style="background:var(--acc)"></i>Spent <i class="dot" style="background:#8b8fd8"></i>Put into savings</small></p>
 ${(x=>`<div class="row" style="cursor:default"><small>${mName(month)}: income ${F(x.i)} · spent ${F(x.s)} · debt payments ${F(debtPaid(month))} · saved ${F(x.v)}</small></div>`)({i:income(month),s:sum(S.tx.filter(t=>t.type==='expense'&&t.date.startsWith(month)),V),v:saved(month)})}</div>`}
function assumptions(){
 const p=S.plan=S.plan||{months:{}};p.months=p.months||{};
 const last=S.tx.filter(t=>t.type==='income'&&t.cat==='Salary').sort((a,b)=>b.date.localeCompare(a.date))[0];
 const rec=S.recurring.filter(r=>r.active);
 const salaryRec=rec.filter(r=>r.type==='income'&&r.cat==='Salary');
 const fixed=sum(rec.filter(r=>r.type==='expense'),r=>FX(r)/r.every),budgets=sum(S.categories.filter(c=>c.kind==='expense'),c=>c.budget||0);
 return {p,rec,salary:p.income??(salaryRec.length?null:last?V(last):0),salaryFrom:p.income!=null?'your figure':salaryRec.length?'your recurring salary':last?'your last salary':'not set',spend:p.spend??Math.max(0,Math.round(budgets-fixed)),spendFrom:p.spend!=null?'your figure':'your budgets minus recurring payments',save:p.save||0}}
function occurrences(r,ym){if(!r.next)return 0;let d=r.next,n=0;for(let i=0;i<400&&d.slice(0,7)<=ym;i++){if(d.startsWith(ym))n++;d=addMonths(d,r.every,r.day)}return n}
let years=1;
function project(){
 const A=assumptions(),now=new Date();let spend=sum(S.accounts.filter(a=>a.include&&!PENS(a)),B),savings=sum(S.accounts.filter(a=>SAVE(a)&&!a.include),B),pension=sum(S.accounts.filter(PENS),B),grown=0;
 const pot=id=>{const a=acc(id);return !a?null:PENS(a)?'pension':a.include?'spend':'save'};
 const own=A.p.allSame?[]:S.accounts.filter(a=>a.rate&&!PENS(a)&&a.type!=='card').map(a=>({a,v:B(a)}));
 const move=(id,v)=>own.forEach(x=>{if(x.a.id===id)x.v+=v});
 const loans=(S.debts||[]).map(d=>({d,s:schedule(d),left:owedNow(d)}));
 const g=y=>Math.pow(1+(y||0)/100,1/12)-1,gs=g(A.p.yield),gp=g(A.p.pyield);
 const rows=[];for(let i=1;i<=years*12;i++){const ym=iso(new Date(now.getFullYear(),now.getMonth()+i,1,12)).slice(0,7),o=A.p.months[ym]||{};
  let inc=0,out=0,d={spend:0,save:0,pension:0};
  const is=Math.max(0,savings-sum(own.filter(x=>pot(x.a.id)==='save'),x=>x.v))*gs,ip=Math.max(0,pension)*gp;savings+=is;pension+=ip;grown+=is+ip;
  for(const x of own){const it=Math.max(0,x.v)*x.a.rate/1200;x.v+=it;if(pot(x.a.id)==='spend')spend+=it;else savings+=it;grown+=it}
  const salary=o.income??A.salary;if(salary!=null){inc+=salary;d.spend+=salary}
  for(const r of A.rec){if(r.type==='debt')continue;const v=FX(r)*occurrences(r,ym);if(!v)continue;const where=pot(r.acc);
   if(r.type==='income'){if(r.cat==='Salary'&&salary!=null)continue;inc+=v;if(where)d[where]+=v;move(r.acc,v)}
   else if(r.type==='expense'){out+=v;if(where)d[where]-=v;move(r.acc,-v)}
   else{const to=pot(r.to);if(where)d[where]-=v;if(to)d[to]+=v;move(r.acc,-v);move(r.to,v)}}
  for(const x of loans){if(!x.s.link)continue;const v=x.s.byMonth[ym]||0,where=pot(x.s.link.acc);out+=v;if(where)d[where]-=v}
  out+=A.spend+(o.extra||0);d.spend-=A.spend+(o.extra||0)+A.save;d.save+=A.save;
  spend+=d.spend;savings+=d.save;pension+=d.pension;rows.push({ym,inc,out,save:d.save,spend,savings,pension,o,grown})}
 const owedEnd=sum(loans,x=>{const last=rows.at(-1).ym;if(x.s.end&&x.s.end.slice(0,7)<=last)return 0;const yr=x.s.years.find(y=>y.year===last.slice(0,4));return x.s.pay&&yr?x.s.points[Math.min(years*12,x.s.points.length-1)]:x.left});
 return {A,rows,owedEnd}}
function line(rows){const all=rows.flatMap(r=>[r.spend,r.savings,0]),lo=Math.min(...all),hi=Math.max(...all,1),x=i=>8+i*(284/(rows.length-1)),y=v=>112-(v-lo)/(hi-lo||1)*104;
 const path=(k,c)=>`<polyline fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" points="${rows.map((r,i)=>x(i)+','+y(r[k])).join(' ')}"/>`;
 return `<svg viewBox="0 0 300 120" class="line" role="img" aria-label="Forecast of spending money and savings"><line x1="8" x2="292" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/>${path('spend','var(--acc)')}${path('savings','#8b8fd8')}</svg>`}
function forecast(){const{A,rows,owedEnd}=project(),end=rows.at(-1),neg=rows.find(r=>r.spend<0);
 const monthly=rows.map(r=>`<div class="row" data-plan="${r.ym}"><div><span class="t">${mName(r.ym)}${r.o.income!=null||r.o.extra?' *':''}</span><small>In ${F(r.inc)} · Out ${F(r.out)}${r.save?' · Saved '+F(r.save):''}</small></div><div style="text-align:right"><span class="amt ${r.spend<0?'bad':''}">${F(r.spend)}</span><br><small>+ ${F(r.savings)} saved</small></div></div>`).join('');
 const yearly=()=>{const by={};rows.forEach(r=>{const y=r.ym.slice(0,4),o=by[y]=by[y]||{inc:0,out:0};o.inc+=r.inc;o.out+=r.out;o.last=r});return Object.entries(by).map(([y,o])=>`<div class="row" style="cursor:default"><div><span class="t">${y}</span><small>In ${F(o.inc)} · Out ${F(o.out)}</small></div><div style="text-align:right"><span class="amt">${F(o.last.spend)}</span><br><small>+ ${F(o.last.savings)} saved</small></div></div>`).join('')};
 return `<h1>Forecast</h1><div class="seg">${[1,5,10].map(n=>`<button data-years="${n}" class="${years===n?'on':''}">${n} year${n>1?'s':''}</button>`).join('')}</div>
 <button class="g" id="planner" data-do="planner" style="margin:0 0 10px">Savings planner: how much should I save?</button>
 <div class="hero"><small>By ${mName(end.ym)}</small><b>${F(end.spend+end.savings)}</b><small>Spending money ${F(end.spend)} · Savings ${F(end.savings)}<br>Pension, separate: ${F(end.pension)}${end.grown?'<br>Includes '+F(end.grown)+' of returns':''}${(S.debts||[]).length?'<br>Debts left: '+F(owedEnd):''}</small></div>
 ${neg?`<div class="banner">Spending money goes below zero in ${mName(neg.ym)}.</div>`:''}
 <div class="card">${[['Expected salary',A.salaryFrom,A.salary==null?'Recurring':F(A.salary)],['Day-to-day spending',A.spendFrom,F(A.spend)],['Extra savings a month','On top of recurring transfers',F(A.save)],['Average yearly return',A.p.allSame?'All savings · pension':[...S.accounts.filter(a=>a.rate).map(a=>esc(a.name)+' '+a.rate+'%'),'Other savings · pension'].join('<br>'),(A.p.yield||0)+'% · '+(A.p.pyield||0)+'%']].map(([a,b,c])=>`<div class="row" data-do="assume"><div>${a}<br><small>${b}</small></div><span class="amt">${c}</span></div>`).join('')}</div>
 <button class="g" data-do="assume" style="margin:0 0 10px">Change these</button>
 <div class="card">${line(rows)}<p class="note"><small><i class="dot" style="background:var(--acc)"></i>Spending money <i class="dot" style="background:#8b8fd8"></i>Savings</small></p></div>
 <h2>${years===1?'Month by month · tap to adjust':'Year by year'}</h2><div class="card">${years===1?monthly:yearly()}</div>
 <p class="note"><small>An estimate from your current balances, starting next month. Returns are your assumption and investments can also fall. Salary and spending stay flat unless you change a month.</small></p>`}
function editAssumptions(){const{A}=assumptions()&&{A:assumptions()};
 sheet('Forecast settings',`<label>Expected salary a month (${SYM}), empty = automatic</label><input id="i" inputmode="decimal" value="${A.p.income??''}"><label>Day-to-day spending a month (${SYM}), empty = automatic</label><input id="s" inputmode="decimal" value="${A.p.spend??''}"><label>Extra savings a month (${SYM})</label><input id="v" inputmode="decimal" value="${A.p.save??''}"><label>Average yearly return on savings and investments without their own rate (%)</label><input id="y" inputmode="decimal" value="${A.p.yield??''}"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="as" ${A.p.allSame?'checked':''}> Use this one rate for all savings instead</label><label>Expected yearly return on pension (%)</label><input id="py" inputmode="decimal" value="${A.p.pyield??''}"><button class="p" id="ok">Save</button>`);
 $('#ok').onclick=()=>{S.plan.income=num($('#i').value);S.plan.spend=num($('#s').value);S.plan.save=num($('#v').value);S.plan.yield=num($('#y').value);S.plan.allSame=$('#as').checked;S.plan.pyield=num($('#py').value);save();close()};}
function editPlanMonth(ym){const A=assumptions(),o=A.p.months[ym]||{};
 sheet(mName(ym),`<label>Salary this month (${SYM}), if different</label><input id="i" inputmode="decimal" value="${o.income??''}"><label>Extra one-off costs (${SYM}), such as a holiday</label><input id="x" inputmode="decimal" value="${o.extra??''}"><button class="p" id="ok">Save</button>`);
 $('#ok').onclick=()=>{const income=num($('#i').value),extra=num($('#x').value);if(income==null&&!extra)delete A.p.months[ym];else A.p.months[ym]={...(income!=null?{income}:{}),...(extra?{extra}:{})};save();close()};}
views.forecast=forecast;
views.wealth=()=>`<h1>Wealth</h1><div class="seg">${[['overview','Overview'],['accounts','Accounts'],['debts','Debts'],['net','Net worth']].map(([k,l])=>`<button data-seg="${k}" class="${seg===k?'on':''}">${l}</button>`).join('')}</div>${seg==='overview'?overview():seg==='accounts'?views.pots():seg==='debts'?debts():netWorth()}`;
document.addEventListener('click',e=>{const el=e.target.closest('[data-seg],[data-debt],[data-plan],[data-month],[data-years],[data-asset],[data-do="newdebt"],[data-do="newasset"],[data-do="assume"],[data-do="planner"]');if(!el||!S)return;const x=el.dataset;
 if(x.seg){seg=x.seg;render()}else if(x.debt)viewDebt(debtOf(x.debt));else if(x.years){years=+x.years;render()}else if(x.asset)editAsset(S.assets.find(a=>a.id===x.asset));else if(x.do==='newasset')editAsset();else if(x.do==='planner')planner();else if(x.plan)editPlanMonth(x.plan);else if(x.month){month=x.month;render()}else if(x.do==='newdebt')editDebt();else editAssumptions()});
navigator.storage?.persist?.();
post();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&post()&&!D.open)render()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
render();

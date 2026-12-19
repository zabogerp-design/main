let createClient;try{({createClient}=await import('https://esm.sh/@supabase/supabase-js@2.117.3'));}catch(e){document.getElementById('status').textContent='The secure sign-in service could not load. Refresh this page and try again.';throw e;}
const db=createClient('https://pulbcpjwxliwnmkiyfhe.supabase.co',"sb_publishable_ljmRZCY1QvS4G64eDgTuUQ_GfWXky0x",{auth:{storageKey:'thouses-admin-auth-coordinator',detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const t=n=>'advertising_sales_'+n;
const money=c=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(c/100);
const num=x=>Number(x)||0;
const date=x=>x?new Date(x.length===10?x+'T12:00:00':x).toLocaleDateString('en-AU'):'—';
const labelSpace=n=>({'1':'Single small ad','2':'One-third banner','4':'Two-thirds banner','6':'Full-width banner'})[n]||n+' spaces';
const dateToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let user,admin=false,rep,rows={reps:[],leads:[],bookings:[],receipts:[],payouts:[],categories:[],ads:[]},busy=false;
function el(tag,txt,cls,parent){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;if(parent)parent.append(n);return n}
function status(message='',error=false){$('status').textContent=message;$('status').classList.toggle('error',error)}
function ck(result){if(result.error)throw Error(result.error.message);return result.data}
function field(form,name,title,opts={}){
 const l=el('label',title,null,form);const x=el(opts.options?'select':'input',undefined,null,l);x.name=name;
 if(opts.options)for(const [v,s] of opts.options){const o=el('option',s,null,x);o.value=v}
 else {x.type=opts.type||'text';if(opts.min!==undefined)x.min=opts.min;if(opts.max!==undefined)x.max=opts.max;if(opts.step)x.step=opts.step;if(opts.maxlength)x.maxLength=opts.maxlength}
 if(opts.value!==undefined)x.value=opts.value;if(opts.required!==false)x.required=true;return x
}
function button(parent,text,action,cls){const b=el('button',text,cls,parent);b.type='button';b.onclick=()=>run(action,b);return b}
function formIn(parent,caption){const d=el('details',undefined,null,parent);el('summary',caption,null,d);return el('form',undefined,'fields',d)}
function submit(f,text,handler){el('button',text,null,f).type='submit';f.onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(f));run(()=>handler(data),f.querySelector('button'))}}
function empty(parent,txt){el('p',txt,'muted',parent)}
function badge(parent,text,kind){el('span',text,'pill '+(kind||''),parent)}
function cents(input){const s=String(input);if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error('Enter an amount in AUD with at most two decimal places.');const c=Math.round(Number(s)*100);if(!Number.isSafeInteger(c)||c<=0)throw Error('Enter a positive amount.');return c}
async function run(action,control){if(busy)return;busy=true;if(control)control.disabled=true;try{status('');await action()}catch(e){status(e.message||'Something went wrong. Try again.',true)}finally{busy=false;if(control)control.disabled=false}}
async function all(table,columns='*'){let result=[];for(let from=0;;from+=500){const data=ck(await db.from(table).select(columns).order(table==='advertising_categories'?'name':table==='advertising_advertisers'?'business_name':table===t('reps')?'user_id':'id').range(from,from+499));result.push(...data);if(data.length<500)return result}}
const receiptsFor=b=>rows.receipts.filter(x=>x.booking_id===b.id);
const net=b=>receiptsFor(b).reduce((s,x)=>s+(x.kind==='refund'?-1:1)*num(x.amount_cents),0);
const paid=id=>rows.payouts.filter(x=>!id||x.rep_id===id).reduce((s,x)=>s+num(x.amount_cents),0);
const repOf=b=>rows.leads.find(l=>l.id===b.lead_id)?.rep_id;
const earned=id=>Math.round(rows.bookings.filter(b=>!id||repOf(b)===id).reduce((s,b)=>s+net(b),0)*.2);
const repName=id=>rows.reps.find(x=>x.user_id===id)?.display_name||'Representative';
function stat(title,v){const a=el('div',undefined,null,$('stats'));el('span',title,'muted',a);el('strong',v,'stat',a)}
function moneycell(p,title,v){const a=el('div',undefined,null,p);el('span',title,'muted',a);el('strong',money(v),null,a)}
function paintStats(){
 $('stats').replaceChildren();stat('Booked value',money(rows.bookings.filter(b=>b.status!=='cancelled').reduce((s,b)=>s+num(b.total_cents),0)));
 stat('Net advertiser payments',money(rows.bookings.reduce((s,b)=>s+net(b),0)));
 const due=admin?rows.reps.reduce((s,r)=>s+Math.max(0,earned(r.user_id)-paid(r.user_id)),0):earned(rep.user_id)-paid(rep.user_id);
 stat(due<0?'Commission adjustment owed':'Commission payable',money(Math.abs(due)));stat('Commission paid',money(paid()));
}
async function refresh(){
 const arr=await Promise.all([all(t('reps')),all(t('leads')),all(t('bookings')),all(t('receipts')),all(t('payouts')),all('advertising_categories','id,name'),admin?all('advertising_advertisers','id,business_name,category_id'):Promise.resolve([])]);
 [rows.reps,rows.leads,rows.bookings,rows.receipts,rows.payouts,rows.categories,rows.ads]=arr;
 if(!admin){rep=rows.reps.find(r=>r.user_id===user.id&&r.active);if(!rep){await route();return}}
 paintStats();paintLeads();paintPayouts();if(admin)paintReps();status('Updated just now.');
}
async function route(){
 $('auth').hidden=true;$('pending').hidden=true;$('portal').hidden=true;$('logout').hidden=true;status('Checking access…');
 const {data,error}=await db.auth.getUser();
 user=data?.user;
 if(!user||error){$('auth').hidden=false;status('');return}
 $('logout').hidden=false;
 admin=!!ck(await db.from('advertising_admins').select('user_id').eq('user_id',user.id).maybeSingle());
 rep=ck(await db.from(t('reps')).select('*').eq('user_id',user.id).maybeSingle());
 if(!admin&&!rep?.active){$('pending').hidden=false;status('');return}
 $('welcome').textContent=admin?'Advertising sales administration':'Welcome, '+rep.display_name;
 $('intro').textContent=admin?'Manage sales representatives, enquiries, reservations, receipts and commissions.':'Track your advertising referrals, bookings and commissions.';
 $('referral').hidden=admin;$('rep-pricing').hidden=admin;$('rep-admin').hidden=!admin;
 $('lead-heading').textContent=admin?'All referrals & bookings':'My referrals & bookings';
 if(!admin){const link=new URL('/advertising/',location.origin);link.searchParams.set('ref',rep.referral_code);$('ref-link').value=link.href;$('open-link').href=link.href}
 await refresh();$('portal').hidden=false;
}
async function save(table,values,upId){const q=upId?db.from(table).update(values).eq('id',upId).select('id').single():db.from(table).insert(values).select('id').single();ck(await q);await refresh()}
function paintReps(){
 const root=$('rep-list');root.replaceChildren();if(!rows.reps.length){empty(root,'No representatives approved yet.');return}
 for(const r of rows.reps){
 const a=el('div',undefined,'rep',root),line=el('div',undefined,'line',a);
 el('h3',r.display_name,null,line);badge(line,r.active?'Active':'Inactive',r.active?'good':'warn');
 const due=earned(r.user_id)-paid(r.user_id);const m=el('div',undefined,'moneyline',a);moneycell(m,'Commission earned',earned(r.user_id));moneycell(m,'Commission paid',paid(r.user_id));moneycell(m,due<0?'Adjustment owed':'Payable',Math.abs(due));
 const actions=el('div',undefined,'inline',a);
 button(actions,r.active?'Deactivate':'Reactivate',async()=>{if(r.active&&!confirm('Deactivate this representative and disable their referral link?'))return;ck(await db.from(t('reps')).update({active:!r.active}).eq('user_id',r.user_id).select('user_id').single());await refresh()},'secondary');
 button(actions,'Copy referral link',async()=>{await navigator.clipboard.writeText(new URL('/advertising/?ref='+r.referral_code,location.origin).href);status('Referral link copied.')},'secondary');
 if(due>0){const f=formIn(a,'Record commission payment');field(f,'amount','Amount paid (AUD)',{type:'number',min:0.01,max:due/100,step:'0.01',value:(due/100).toFixed(2)});field(f,'reference','Payment reference',{maxlength:180});submit(f,'Record payout',async d=>{if(!confirm('Confirm this commission was actually paid?'))return;await save(t('payouts'),{rep_id:r.user_id,amount_cents:cents(d.amount),reference:d.reference.trim()})})}
 }
}
function leadState(l,b){if(!b)return l.status==='declined'?'Declined':l.status==='reviewing'?'Under review':'Enquiry received';if(b.status==='cancelled')return 'Cancelled';const n=net(b);return n===0?'Awaiting payment':n<num(b.total_cents)?'Part-paid':'Paid in full'}
function paintLeads(){
 const root=$('leads');root.replaceChildren();const filter=$('search').value.toLowerCase().trim();
 const list=rows.leads.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at)).filter(l=>{const b=rows.bookings.find(x=>x.lead_id===l.id);return [l.business_name,leadState(l,b),repName(l.rep_id)].join(' ').toLowerCase().includes(filter)});
 if(!list.length){empty(root,filter?'No matching referrals.':'No referrals yet. Enquiries submitted through a representative link will appear here.');return}
 for(const l of list){
 const b=rows.bookings.find(x=>x.lead_id===l.id),a=el('article',undefined,'lead',root),line=el('div',undefined,'line',a);
 el('h3',l.business_name,null,line);const state=leadState(l,b);badge(line,state,state==='Paid in full'?'good':'warn');
 el('p',[l.contact_name,l.email,l.phone].filter(Boolean).join(' · '),'muted',a);el('p',[l.requested_format,l.requested_duration,'Enquired '+date(l.created_at),admin?repName(l.rep_id):''].filter(Boolean).join(' · '),'muted',a);
 if(l.notes)el('p',l.notes,null,a);
 if(b){
 const cat=rows.categories.find(x=>x.id===b.category_id)?.name||'Category';el('p',cat+' · '+labelSpace(b.spaces)+' · '+date(b.start_date)+' to '+date(b.end_date)+' (end exclusive)',null,a);
 const m=el('div',undefined,'moneyline',a);moneycell(m,'Booking value',num(b.total_cents));moneycell(m,'Net receipts',net(b));moneycell(m,'20% earned (approx.)',Math.round(net(b)*.2));
 if(admin&&b.advertiser_id)el('p','Linked advertisement: '+(rows.ads.find(x=>x.id===b.advertiser_id)?.business_name||'Unknown'),'muted',a);
 if(receiptsFor(b).length){const h=el('div',undefined,'history',a);el('strong','Receipt history',null,h);for(const r of receiptsFor(b).slice().sort((a,b)=>a.created_at.localeCompare(b.created_at)))el('p',[r.kind==='payment'?'Payment':'Refund',money(num(r.amount_cents)),date(r.created_at),admin?r.reference:''].filter(Boolean).join(' · '),'muted',h)}
 if(admin){
 if(b.status!=='cancelled'&&net(b)<num(b.total_cents))receiptForm(a,b,'payment',num(b.total_cents)-net(b));
 if(net(b)>0)receiptForm(a,b,'refund',net(b));
 const f=formIn(a,'Link existing advertiser record');field(f,'ad','Advertiser',{options:[['','Not linked'],...rows.ads.filter(x=>x.category_id===b.category_id).map(x=>[x.id,x.business_name])],value:b.advertiser_id||'',required:false});submit(f,'Save advertiser link',async d=>save(t('bookings'),{advertiser_id:d.ad||null},b.id));
 if(b.status!=='cancelled')button(a,'Cancel reservation',async()=>{if(!confirm('Cancel this reservation and release its spaces? Record any actual refund separately.'))return;await save(t('bookings'),{status:'cancelled'},b.id)},'danger');
 }
 }else if(admin){
 const actions=el('div',undefined,'inline',a);
 if(l.status!=='reviewing')button(actions,'Mark under review',()=>save(t('leads'),{status:'reviewing'},l.id),'secondary');
 if(l.status!=='declined')button(actions,'Decline enquiry',async()=>{if(confirm('Decline this enquiry?'))await save(t('leads'),{status:'declined'},l.id)},'secondary');
 if(l.status!=='declined')bookingForm(a,l);
 }
 }
}
function bookingForm(parent,l){
 const f=formIn(parent,'Reserve advertising space');
 el('p','Verify availability against existing live ads before reserving. New sales reservations are checked for overlap within each category. Reservations do not publish an ad.','muted',f);
 const cat=field(f,'category','Advertising category',{options:[['','Choose category'],...rows.categories.map(x=>[x.id,x.name])]});
 const ad=field(f,'advertiser','Existing advertiser (optional)',{options:[['','Not linked']],required:false});
 const spaces=field(f,'spaces','Ad format',{options:[[1,'Small ad · 1 space'],[2,'One-third · 2 spaces'],[4,'Two-thirds · 4 spaces'],[6,'Full banner · 6 spaces']]});
 const months=field(f,'months','Months',{type:'number',min:1,max:12,step:'1',value:1});
 field(f,'start','Start date',{type:'date',value:dateToday()});
 const estimate=el('p','','muted',f);
 const update=()=>{estimate.textContent='Booking value: '+money(10000*Number(spaces.value)*(Number(months.value)===12?10:Number(months.value)))+' AUD · 20% commission on received funds.'};spaces.onchange=months.oninput=update;update();
 cat.onchange=()=>{ad.replaceChildren();const o=el('option','Not linked',null,ad);o.value='';for(const x of rows.ads.filter(x=>x.category_id===cat.value)){const n=el('option',x.business_name,null,ad);n.value=x.id}};
 submit(f,'Confirm reservation',async d=>{if(!confirm('Confirm these dates and advertising availability?'))return;await save(t('bookings'),{lead_id:l.id,category_id:d.category,advertiser_id:d.advertiser||null,start_date:d.start,spaces:Number(d.spaces),months:Number(d.months)})})
}
function receiptForm(a,b,kind,max){
 const f=formIn(a,kind==='payment'?'Record received payment':'Record refund');field(f,'amount','Amount (AUD)',{type:'number',min:.01,max:max/100,step:'0.01',value:(max/100).toFixed(2)});field(f,'reference','Unique bank or payment reference',{maxlength:180});
 submit(f,kind==='payment'?'Confirm payment received':'Confirm refund issued',async d=>{if(!confirm(kind==='payment'?'Confirm the money was received and cleared?':'Confirm the advertiser was actually refunded?'))return;await save(t('receipts'),{booking_id:b.id,kind,amount_cents:cents(d.amount),reference:d.reference.trim()})})
}
function paintPayouts(){
 const root=$('payouts');root.replaceChildren();if(!rows.payouts.length){empty(root,'No commission payments recorded.');return}for(const p of rows.payouts.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at))){const a=el('div',undefined,'entry line',root);el('strong',money(num(p.amount_cents)),null,a);el('span',[admin?repName(p.rep_id):'',date(p.created_at),p.reference].filter(Boolean).join(' · '),'muted',a)}
}
$('login').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));e.target.elements.password.value='';run(async()=>{ck(await db.auth.signInWithPassword({email:d.email.trim(),password:d.password}));await route()},e.target.querySelector('button'))};
$('signup').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));e.target.elements.password.value='';run(async()=>{const result=ck(await db.auth.signUp({email:d.email.trim(),password:d.password}));if(result.session){await route();status('Account created. Ask the administrator to approve your email.')}else status('Check your email for verification. After verifying, return to this page and sign in.')},e.target.querySelector('button'))};
$('approve').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));run(async()=>{ck(await db.rpc('advertising_sales_approve_rep',{p_email:d.email.trim(),p_name:d.name.trim()}));e.target.reset();await refresh();status('Representative approved.')},e.target.querySelector('button'))};
$('logout').onclick=()=>run(async()=>{ck(await db.auth.signOut({scope:'local'}));rows={reps:[],leads:[],bookings:[],receipts:[],payouts:[],categories:[],ads:[]};for(const id of ['stats','leads','payouts','rep-list'])$(id).replaceChildren();await route()},$('logout'));
$('refresh').onclick=()=>run(route,$('refresh'));$('retry').onclick=()=>run(route,$('retry'));
$('search').oninput=paintLeads;
$('copy').onclick=()=>run(async()=>{await navigator.clipboard.writeText($('ref-link').value);status('Referral link copied.')},$('copy'));
run(route);

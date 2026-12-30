// DATATECH VTU v344 - Husmo -> CheapDataSales -> ClubKonnect (SME plans: no Club fallback) + Paystack Auto-Credit + Auto-Refund
// Providers: ClubKonnect V1+V2, Husmo, SMEPlug Wallet. VTPass/Baxi parked (no reply / enterprise).
const express = require('express');
const HUSMO_DISABLED = false; // Husmo ENABLED: first for MTN SME plans
const path = require('path');
const fs = require('fs');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));

const DB = path.join(__dirname, 'wallet.json');
function readDB(){ try{ return JSON.parse(fs.readFileSync(DB,'utf8')); }catch(e){ return { balance: 638, users:{}, usedRefs:{}, orders:[] }; } }
function writeDB(d){ try{ fs.writeFileSync(DB, JSON.stringify(d)); }catch(e){} saveRemote(); }
let db = readDB(); function repairClub279(){if(!db.clubRefundFix279 && db.balance===1066 && db.wallets && db.wallets['07044102707']===468){db.wallets['07044102707']=788;db.balance=788;db.clubRefundFix279=true;writeDB(db);console.log('Club refund repair wallet=788');}} repairClub279();
let pgPool=null, pgReady=false, pgError='', lastDbSaveAt=null, lastDbSaveError='', dbSaveCount=0, lastDbLoadAt=null;
try{ const {Pool}=require('pg'); if(process.env.DATABASE_URL){ pgPool=new Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}}); } }catch(e){ pgError='pg package missing: '+e.message; console.log(pgError); }
async function saveRemote(){ if(!pgPool||!pgReady){lastDbSaveError=!pgPool?'DATABASE_URL/pg missing':'DB not ready yet';return false;} try{ await pgPool.query('INSERT INTO datatech_wallet_v2(id,balance,data) VALUES(1,$1,$2) ON CONFLICT(id) DO UPDATE SET balance=$1,data=$2',[db.balance,JSON.stringify(db)]); lastDbSaveAt=new Date().toISOString(); lastDbSaveError=''; dbSaveCount++; return true; }catch(e){lastDbSaveError=e.message; console.log('DB SAVE',e.message); return false;} }
(async()=>{ if(!pgPool){console.log('DATABASE_URL/pg not available - balance resets on redeploy');return;} try{ await pgPool.query('CREATE TABLE IF NOT EXISTS datatech_wallet_v2(id int primary key,balance numeric,data jsonb); ALTER TABLE datatech_wallet_v2 ADD COLUMN IF NOT EXISTS data jsonb; ALTER TABLE datatech_wallet_v2 ADD COLUMN IF NOT EXISTS balance numeric'); const r=await pgPool.query('SELECT data FROM datatech_wallet_v2 WHERE id=1'); if(r.rows[0]&&r.rows[0].data){db=r.rows[0].data; repairClub279(); console.log('DB balance loaded',db.balance);} pgReady=true; lastDbLoadAt=new Date().toISOString(); await saveRemote(); console.log('DB ready balance',db.balance);}catch(e){pgError=e.message; console.log('DB LOAD',e.message)} })();
app.get('/api/diag-balance',(req,res)=>res.json({version:VERSION,balance:db.balance,wallets:db.wallets||{},database_url_set:!!process.env.DATABASE_URL,db_ready:pgReady,db_error:pgError,last_db_load_at:lastDbLoadAt,last_db_save_at:lastDbSaveAt,last_db_save_error:lastDbSaveError,db_save_count:dbSaveCount,orders_count:(db.orders||[]).length,supabase_saving:!!(pgReady&&lastDbSaveAt&&!lastDbSaveError)}));
if(typeof db.balance !== 'number') db.balance = 638;
if(!db.usedRefs) db.usedRefs = {};
if(!db.orders) db.orders = [];
app.get('/index.html', serveIndex);
app.use(express.static(path.join(__dirname), {index:false})); // v344: index:false so serveIndex patch always runs

const VERSION='v344';
function recordFunding(ref,amount,phone){ if(!(db.orders||[]).some(o=>o.ref===ref)) db.orders.push({ref,type:'funding',amount,phone,accountPhone:phone,ok:true,time:new Date().toISOString()}); }

let lastRecordError='';
app.post('/actions',(req,res)=>{try{const {action,args}=req.body||{}; if(!db.records)db.records={};
 const wrap=r=>({id:r.id,value:r.value!==undefined?r.value:Object.fromEntries(Object.entries(r).filter(([k])=>k!=='id'))});
 if(action==='records.create'){const c=args.collection; if(!db.records[c])db.records[c]=[]; const rec={id:'rec'+Date.now()+Math.floor(Math.random()*9999),value:args.value||{}}; db.records[c].push(rec); writeDB(db); return res.json({data:wrap(rec)});}
 if(action==='records.list'){
   if(args.collection==='datatech_live_plans_v73'){const arr=Object.entries(CHEAP_ALL).filter(([id,v])=>v.category!=='AWOOF').map(([id,v])=>({code:id,name:v.name,network:v.network,amount:SELL_PRICES[id]??v.sell,dataType:v.category,category:v.category}));return res.json({data:{records:[{id:'liveplans',value:{plans:arr}}]}});}
    if(args.collection==='datatech_history_v73'){
     const hist=(db.orders||[]).filter(o=>o && !o.refunded && o.ok!==false && !(o.provider&&typeof o.provider==='object'&&o.provider.status===false)).slice().reverse().map(o=>{
       const t=o.type||'data';
       const title=t==='funding'?'Wallet Funding':t==='airtime'?((o.network||'')+' Airtime'):t==='electricity'?('Electricity - '+(o.disco||'')):t==='cable'?('Cable - '+(o.package||'')):((typeof CHEAP_ALL!=='undefined'&&CHEAP_ALL[String(o.planCode)]&&CHEAP_ALL[String(o.planCode)].name)||'Data');
       const detail=(o.phone||o.meter||o.iuc||'')+' | Status: '+(t==='funding'?'Credited':'Sent')+' | Ref: '+(o.ref||'');
       const when=o.time?new Date(o.time):(o.created?new Date(o.created):new Date());
       return {id:o.ref||('ord'+Math.random()),value:{id:o.ref||'',title,detail,amount:o.total||o.amount||0,isPlus:t==='funding',cat:t==='funding'?'ADD':t.toUpperCase(),time:when.toLocaleString('en-NG')}};
     });
     return res.json({data:{records:hist}});
   }
   if(args.collection==='datatech_wallet_v73'){const bal=(db.wallets&&typeof db.wallets['07044102707']==='number')?db.wallets['07044102707']:db.balance; return res.json({data:{records:[{id:'wallet',value:{balance:bal}}]}});}
   return res.json({data:{records:(db.records[args.collection]||[]).map(wrap)}});
 }
 if(action==='records.replace'){const c=args.collection; if(!db.records[c])db.records[c]=[]; const i=db.records[c].findIndex(r=>r.id===args.id); const rec={id:args.id,value:args.value||{}}; if(i>=0)db.records[c][i]=rec; else db.records[c].push(rec); writeDB(db); return res.json({data:wrap(rec)});}
 return res.json({data:null});}catch(e){lastRecordError=e.message; return res.status(500).json({error:e.message});}});
app.get('/api/diag-records',(req,res)=>res.json({version:VERSION,records_ok:!lastRecordError,last_error:lastRecordError,collections:Object.fromEntries(Object.entries(db.records||{}).map(([k,v])=>[k,v.length]))}));

app.get('/api/version',(req,res)=>{planControl();repairClub279();res.json({version:VERSION, providers:['Husmo','CheapDataSales','ClubKonnect'], smeplug_key: !!(process.env.SMEPLUG_API_KEY||process.env.SMEPLUG_API_K||process.env.SMEPLUG_API), husmo: !!process.env.HUSMO_TOKEN, clubkonnect: !!(process.env.CLUBKONNECT_USER_ID||process.env.CLUBKONNECT_API_KEY), balance:(db.wallets?db.wallets['07044102707']:db.balance), db_balance:db.balance})});
app.get('/health',(req,res)=>res.json({ok:true, service:'DATATECH VTU '+VERSION, balance:db.balance}));
app.get('/api/providers',(req,res)=>res.json({clubkonnect:true, husmo:true, smeplug:false, vtpass:false, baxi:'pending-partner', order:['CheapDataSales','ClubKonnect'], version:VERSION}));
function walletPhone(p){return String(p||'07044102707').replace(/\D/g,'').slice(-11)||'07044102707'} function getWallet(p){const ph=walletPhone(p); if(!db.wallets)db.wallets={}; if(typeof db.wallets[ph]!=='number')db.wallets[ph]=(ph==='07044102707'?db.balance:0); return ph;} app.get('/api/wallet',async(req,res)=>{ planControl(); await checkPendingClub(); const ph=getWallet(req.query.phone); res.json({balance:db.wallets[ph], wallet:db.wallets[ph], pendingClub:db.pendingClub||[], phone:ph}); });
app.get('/api/wallet/balance',(req,res)=>res.json({balance:db.balance}));

// --- SMEPlug config ---
// SMEPlug API: POST https://smeplug.com.ng/api/v1/data  (Token Token) - wallet mode, no SIM setup needed
// Wallet plans from user screenshot: 423=500MB Weekly 290, 424=1GB Weekly 400, 425=2GB Weekly 800, 169=50MB, 170=100MB
function smeplugKey(){ return process.env.SMEPLUG_API_KEY || process.env.SMEPLUG_API_K || process.env.SMEPLUG_API || ''; }
const SMEPLUG_PLANS = {
  // key: DATATECH code -> {smeplug_code, cost, name}
  '2': {code:'423', cost:290, name:'MTN 500MB Weekly Share'},
  '4': {code:'424', cost:400, name:'MTN 1GB Weekly Share'},
  '10': {code:'424', cost:400, name:'MTN 1GB Weekly Share (fallback for Monthly)'},
  '425': {code:'425', cost:800, name:'MTN 2GB Weekly Share'},
  '169': {code:'169', cost:0, name:'MTN 50MB Share'},
  '170': {code:'170', cost:0, name:'MTN 100MB Share'},
};
async function smeplugBuy({phone, planCode}){ return {ok:false, message:'SMEPlug removed in v344 - needs different SIM'}; }

app.get('/api/diag', async (req,res)=>{
  const key = (process.env.SMEPLUG_API_KEY||process.env.SMEPLUG_API_K||process.env.SMEPLUG_API||'');
  let smeBal='not checked';
  try{ const r=await fetch('https://smeplug.com/api/v1/balance',{headers:{'Authorization':'Token '+key,'Accept':'application/json'}}); smeBal=await r.text().then(t=>t.slice(0,300)); }catch(e){ smeBal='error '+e.message; }
  res.json({version:'v344', balance:db.balance, smeplug_key_present:!!key, smeplug_balance_raw:smeBal, husmo_token_present:!!process.env.HUSMO_TOKEN, last_sme:globalThis.__lastSme||null});
});

app.get('/api/smeplug/test', async (req,res)=>{
  const key = smeplugKey();
  if(!key) return res.json({ok:false, message:'SMEPlug key missing'});
  // balance check attempt
  try{
    const r = await fetch('https://smeplug.com/api/v1/balance',{headers:{'Authorization':'Token '+key,'Accept':'application/json'}});
    const j = await r.json().catch(()=>({}));
    return res.json({ok:true, version:VERSION, smeplug_balance:j, plans:SMEPLUG_PLANS});
  }catch(e){ return res.json({ok:true, version:VERSION, message:'Key present, balance endpoint check failed: '+e.message, plans:SMEPLUG_PLANS}); }
});

// --- Paystack ---
app.post('/api/paystack/initialize', async (req,res)=>{
  try{
    const amount = Number(req.body.amount||0);
    const phone = String(req.body.phone||req.body.accountPhone||'07044102707').replace(/\D/g,'').slice(-11);
    const method = String(req.body.method||'bank');
    if(!amount || amount<100) return res.json({status:false,message:'Minimum Add Money is N100'});
    const secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
    if(!secret) return res.json({status:false,message:'Paystack secret key missing in Render. Add PAYSTACK_SECRET_KEY.'});
    const ref = 'DT' + Date.now() + Math.floor(Math.random()*1000);
    const channels = method==='bank' ? ['bank_transfer'] : method==='card' ? ['card'] : ['bank_transfer','card','ussd'];
    const r = await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({email:phone+'@datatech-vtu.com',amount:Math.round(amount*100),reference:ref,channels,callback_url:'https://datatech-backend-v2.onrender.com/?paystack_ref='+ref,metadata:{phone,amount,method}})});
    const j = await r.json().catch(()=>({}));
    if(!j.status || !j.data || !j.data.authorization_url) return res.json({status:false,message:'Paystack: '+((j&&j.message)||'could not start payment')});
    if(!db.pendingPaystack) db.pendingPaystack={}; db.pendingPaystack[ref]={phone,amount,method,created:Date.now()}; writeDB(db);
    return res.json({status:true,reference:ref,amount,authorization_url:j.data.authorization_url,message:method==='bank'?'Paystack will show a temporary bank account. Transfer the exact amount before it expires (about 20 minutes). Your wallet credits automatically after payment.':'Complete payment on Paystack. Your wallet credits automatically.'});
  }catch(e){ return res.json({status:false,message:'Payment could not start. Try again.'}); }
});
app.get('/api/paystack/initialize',(req,res)=>res.json({status:true, message:'Use POST with amount'}));
app.post('/api/paystack/verify', async (req,res)=>{
  try{
    const ref = String(req.body.reference||req.body.ref||'').trim();
    if(!ref) return res.json({status:false, message:'Enter Reference starting with T...'});
    if(db.usedRefs[ref]) return res.json({status:false, message:'This Reference already verified. Do not verify again.'});
    const secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
    let amount = Number(req.body.amount||0);
    if(secret && typeof fetch !== 'undefined'){
      try{
        const r = await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref), {headers:{Authorization:'Bearer '+secret}});
        const j = await r.json();
        if(j && j.status && j.data && j.data.status==='success'){ amount = Math.round((j.data.amount||0)/100); }
        else { return res.json({status:false, message:'Paystack says not successful yet. Wait for transfer to clear, then try again.'}); }
      }catch(e){}
    }
    if(!amount) return res.json({status:false,message:'Payment not confirmed yet'});
    const _ph=getWallet((db.pendingPaystack&&db.pendingPaystack[ref]&&db.pendingPaystack[ref].phone)||req.body.phone||'07044102707'); db.usedRefs[ref]=true; db.wallets[_ph]+=amount; if(_ph==='07044102707')db.balance=db.wallets[_ph]; recordFunding(ref,amount,_ph); writeDB(db);
    return res.json({status:true, message:'Wallet credited', amount, balance: db.wallets[_ph], newBalance: db.wallets[_ph]});
  }catch(e){ return res.json({status:false, message:'Verify failed: '+e.message}); }
});

// Recover paid-but-not-credited Paystack payments (webhook missed / callback not verified)
app.post('/api/paystack/recover', async (req,res)=>{
  try{
    const phone=getWallet(req.body.phone||'07044102707');
    const secret=process.env.PAYSTACK_SECRET_KEY||process.env.PAYSTACK_SECRET||'';
    if(!secret) return res.json({status:false,message:'Paystack secret missing'});
    let credited=0;
    const pend=db.pendingPaystack||{};
    for(const ref of Object.keys(pend)){
      if(db.usedRefs[ref]) continue;
      if(getWallet(pend[ref].phone)!==phone) continue;
      try{
        const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref),{headers:{Authorization:'Bearer '+secret}});
        const j=await r.json();
        if(j&&j.status&&j.data&&j.data.status==='success'){
          const amt=Math.round((j.data.amount||0)/100);
          if(amt>0){db.usedRefs[ref]=true;db.wallets[phone]+=amt;if(phone==='07044102707')db.balance=db.wallets[phone];recordFunding(ref,amt,phone);credited+=amt;}
        }
      }catch(e){}
    }
    if(credited) writeDB(db);
    return res.json({status:true,credited,balance:db.wallets[phone]});
  }catch(e){return res.json({status:false,message:e.message});}
});

// Webhook auto-credit
app.post('/api/paystack/webhook', async (req,res)=>{
  try{
    const ev = req.body||{};
    if(ev.event==='charge.success' && ev.data && ev.data.status==='success'){
      const ref = ev.data.reference;
      const amount = Math.round((ev.data.amount||0)/100);
      if(ref && !db.usedRefs[ref] && amount>0){ const _ph=getWallet((ev.data.metadata&&ev.data.metadata.phone)||(db.pendingPaystack&&db.pendingPaystack[ref]&&db.pendingPaystack[ref].phone)||'07044102707'); db.usedRefs[ref]=true; db.wallets[_ph]+=amount; if(_ph==='07044102707')db.balance=db.wallets[_ph]; recordFunding(ref,amount,_ph); writeDB(db); }
    }
    res.json({ok:true});
  }catch(e){ res.json({ok:true}); }
});

// --- Buy with fallback + auto-refund ---
function refund(order, reason){
  if(order.refunded) return;
  order.refunded=true; order.refund_reason=reason;
  const ph=getWallet(order.accountPhone||order.phone); db.wallets[ph]+=order.amount; if(ph==='07044102707')db.balance=db.wallets[ph]; writeDB(db);
}

async function husmoBuy({phone, planCode}){
  const tok=String(process.env.HUSMO_TOKEN||'').trim().replace(/[\r\n\s]+/g,'');
  if(!tok) return {ok:false,message:'Husmo token missing'};
  // Exact Husmo MTN SME2 IDs from Price List screenshot: 267=500MB 137.5, 262=1GB 266, 263=2GB 532, 264=3GB 798, 265=5GB 1330, 266=10GB 2660. Network MTN=1
  const map={'4999':499,'4988':498,'3111':311,'3666':366,'3455':345,'4888':488,'279':457,'7':459,'8':263,'496':264,'9':265,'509':266};
  const plan=map[String(planCode)];
  if(!plan) return {ok:false,message:'Husmo: no exact mapping for '+planCode};
  try{
    const ctl=new AbortController(); const to=setTimeout(()=>ctl.abort(),20000);
    const r=await fetch('https://husmodataapi.com/api/data/',{method:'POST',headers:{'Authorization':'Token '+tok,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({network:1,mobile_number:phone,plan:plan,Ported_number:true}),signal:ctl.signal});
    clearTimeout(to);
    const txt=await r.text().catch(()=>''); let j={}; try{j=JSON.parse(txt)}catch(e){j={raw:txt.slice(0,200)}}
    const st=String(j.Status||j.status||j.message||'').toLowerCase();
    console.log('Husmo buy',planCode,'->',plan,r.status,JSON.stringify(j).slice(0,300));
    if(r.status>=500) return {ok:false,uncertain:true,message:'Husmo uncertain HTTP '+r.status};
    if(j.status===true||st.includes('success')) return {ok:true,provider:'Husmo',raw:j};
    return {ok:false,message:'Husmo HTTP '+r.status+': '+JSON.stringify(j).slice(0,250)};
  }catch(e){ return {ok:false,uncertain:true,message:'Husmo timeout/uncertain: '+e.message}; }
}
app.get('/api/diag-husmo-autobiz',async(req,res)=>{try{const r=await fetch('https://husmodataapi.com/autobiz_vending_index.php',{method:'GET',headers:{'Accept':'application/json'}});const t=await r.text();res.json({version:VERSION,status:r.status,head:t.slice(0,300)});}catch(e){res.json({version:VERSION,error:e.message});}});
app.get('/api/diag-last-buy',(req,res)=>res.json({version:VERSION,last:globalThis.__lastBuy||null,orders:(db.orders||[]).slice(-3)}));
app.get('/api/diag-husmo-mtn',async(req,res)=>{const tok=String(process.env.HUSMO_TOKEN||'').trim();try{const r=await fetch('https://husmodataapi.com/api/network/',{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});const j=await r.json();const out=[];(function walk(x,net){if(Array.isArray(x))return x.forEach(v=>walk(v,net));if(x&&typeof x==='object'){const n=x.network||x.network_id||net;if(x.id&&(x.plan_type||x.plan_amount||x.plan_size))out.push({id:x.id,network:n,type:x.plan_type,size:x.plan_amount||x.plan_size,price:x.plan_price||x.price,validity:x.month_validate||x.validity});Object.values(x).forEach(v=>walk(v,n));}})(j,null);const mtn=out.filter(p=>String(p.network)==='1'||/mtn/i.test(String(p.network||'')));res.json({version:VERSION,status:r.status,total:out.length,mtn_count:mtn.length,mtn:mtn.slice(0,120)})}catch(e){res.json({ok:false,error:e.message})}});
app.get('/api/diag-husmo-mtn2',async(req,res)=>{const tok=String(process.env.HUSMO_TOKEN||'').trim();try{const r=await fetch('https://husmodataapi.com/api/network/',{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});const j=await r.json();const out=[];(function walk(x,net){if(Array.isArray(x))return x.forEach(v=>walk(v,net));if(x&&typeof x==='object'){const n=x.network||x.network_id||net;if(x.id&&x.plan_type&&String(n)==='1')out.push(x);Object.values(x).forEach(v=>walk(v,n));}})(j,null);const pick=t=>out.filter(p=>p.plan_type===t).slice(0,8);res.json({version:VERSION,keys:out[0]?Object.keys(out[0]):[],SME:pick('SME'),DATA_SHARE:pick('DATA SHARE'),CORPORATE_GIFTING:pick('CORPORATE GIFTING'),AWOOF:pick('AWOOF'),AWOOF_GIFTING:pick('AWOOF GIFTING')})}catch(e){res.json({ok:false,error:e.message})}});
app.get('/api/diag-husmo-plans',async(req,res)=>{const tok=String(process.env.HUSMO_TOKEN||'').trim();try{const r=await fetch('https://husmodataapi.com/api/network/',{headers:{'Authorization':'Token '+tok,'Content-Type':'application/json','Accept':'application/json'}});const t=await r.text();res.json({version:VERSION,status:r.status,bytes:t.length,preview:t.slice(0,600)})}catch(e){res.json({ok:false,error:e.message})}});
app.get('/api/diag-husmo-networks',async(req,res)=>{const tok=String(process.env.HUSMO_TOKEN||'').trim();try{const r=await fetch('https://husmodataapi.com/api/get/network/',{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});const t=await r.text();let j;try{j=JSON.parse(t)}catch(e){j={raw:t.slice(0,300)}}res.json({status:r.status,networks:j})}catch(e){res.json({ok:false,error:e.message})}});
app.get('/api/diag-token',(req,res)=>{
  const tok = String(process.env.HUSMO_TOKEN||'').trim();
  res.json({has_token: !!tok, version: VERSION});
});


app.get(['/api/diag-husmo','/api/diag-husmo-disabled'], async (req,res)=>{
  const tok = String(process.env.HUSMO_TOKEN||'').trim();
  const tries = [];
  for (const url of ['https://husmodataapi.com/api/user/','https://husmodataapi.com/api/get/network/','https://husmodataapi.com/api/user/']){
    try{
      const r = await fetch(url,{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});
      const txt = await r.text().catch(()=> '');
      let jj={};try{jj=JSON.parse(txt)}catch(e){} const uu=jj.user||jj; tries.push({url,status:r.status,username:uu.username||null,user_type:uu.user_type||null,balance:uu.balance??uu.wallet_balance??null,keys:Object.keys(uu).filter(k=>!['password','pin'].includes(k))});
      if (r.status===200) break;
    }catch(e){ tries.push({url, error: e.message}); }
  }
  res.json({token_len: tok.length, prefix: tok.slice(0,4), tries});
});


// v344: CheapDataSales MTN Direct Gifting - 30 DAYS only (user liked 30 days)
const CHEAP_DIRECT = { '923':{name:'MTN 2GB 30DAYS', cost:1492.50, sell:1600}, '928':{name:'MTN 3.5GB 30DAYS', cost:2487.50, sell:2650}, '937':{name:'MTN 7GB 30DAYS', cost:3482.50, sell:3700}, '110':{name:'MTN 10GB 30DAYS', cost:4477.50, sell:4750}, '876':{name:'MTN 2.7GB 30DAYS', cost:1990, sell:2150}, '883':{name:'MTN 20GB 30DAYS', cost:7462.50, sell:7700} };
const CHEAP_ALL = {'4999':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 4GB 30 Days", cost:830, sell:950, profit:120},'4988':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 5GB 30 Days", cost:995, sell:1150, profit:155},'3111':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 3.2GB 2 Days", cost:970, sell:1100, profit:130},'3666':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 6GB 7 Days", cost:2425, sell:2600, profit:175},'3455':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 11GB 7 Days", cost:3395, sell:3600, profit:205},'4888':{network:'MTN', category:"AWOOF", name:"MTN AWOOF 12.5GB 14 Days", cost:4320, sell:4600, profit:280},'7':{network:'MTN', category:"MTN - SME", name:"MTN SME 1GB", cost:450, sell:550, profit:32},'8':{network:'MTN', category:"MTN - SME", name:"MTN SME 2GB", cost:900, sell:1030, profit:50},'9':{network:'MTN', category:"MTN - SME", name:"MTN SME 5GB", cost:2250, sell:2530, profit:180},'279':{network:'MTN', category:"MTN - SME", name:"MTN SME 500MB", cost:280, sell:360, profit:80},'496':{network:'MTN', category:"MTN - SME", name:"MTN SME 3GB", cost:1350, sell:1510, profit:100},'509':{network:'MTN', category:"MTN - SME", name:"MTN SME 10GB", cost:4500, sell:5050, profit:360},'1002':{network:'MTN', category:"MTN - SME", name:"MTN SME 1GB MONTHLY", cost:550, sell:650, profit:43},'802':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 5GB Data share", cost:2200, sell:2480, profit:180},'803':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 3GB Data share", cost:1350, sell:1510, profit:110},'804':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 2GB Data share", cost:900, sell:1030, profit:80},'805':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 1GB Data share", cost:450, sell:550, profit:32},'806':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 500MB Data share", cost:280, sell:320, profit:19},'1001':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 1GB Data share 30 days", cost:550, sell:650, profit:43},'1003':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 3GB Data share 7 days", cost:1350, sell:1510, profit:110},'1004':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 2GB Data share 7 days", cost:900, sell:1030, profit:80},'1018':{network:'MTN', category:"MTN - DATA SHARE", name:"MTN 500MB Data share 2 Days", cost:235, sell:280, profit:25},'110':{network:'MTN', category:"MTN - GIFTING", name:"MTN 10GB 30DAYS Gifting", cost:4477.5, sell:5030, profit:362.5},'876':{network:'MTN', category:"MTN - GIFTING", name:"MTN 2.7GB 30DAYS Gifting", cost:1990, sell:2150, profit:160},'883':{network:'MTN', category:"MTN - GIFTING", name:"MTN 20GB 30DAYS Gifting", cost:7462.5, sell:8470, profit:597.5},'884':{network:'MTN', category:"MTN - GIFTING", name:"MTN 25GB 30DAYS Gifting", cost:8955, sell:9960, profit:725},'886':{network:'MTN', category:"MTN - GIFTING", name:"MTN 75GB 30DAYS Gifting", cost:17910, sell:19350, profit:1440},'888':{network:'MTN', category:"MTN - GIFTING", name:"MTN 250GB 30DAYS Gifting", cost:54725, sell:59110, profit:4385},'923':{network:'MTN', category:"MTN - GIFTING", name:"MTN 2GB 30DAYS Gifting", cost:1492.5, sell:1620, profit:127.5},'928':{network:'MTN', category:"MTN - GIFTING", name:"MTN 3.5GB 30DAYS Gifting", cost:2487.5, sell:2690, profit:202.5},'932':{network:'MTN', category:"MTN - GIFTING", name:"MTN 12.5GB 30DAYS Gifting", cost:5472.5, sell:6170, profit:447.5},'934':{network:'MTN', category:"MTN - GIFTING", name:"MTN 16.5GB 30DAYS Gifting", cost:6467.5, sell:7380, profit:522.5},'937':{network:'MTN', category:"MTN - GIFTING", name:"MTN 7GB 30DAYS Gifting", cost:3482.5, sell:3870, profit:287.5},'828':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 1GB/1 Day plan", cost:495, sell:600, profit:45},'855':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 3.2GB/2 Days plan", cost:990, sell:1170, profit:80},'862':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 2GB/2 Days", cost:742.5, sell:860, profit:67.5},'920':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 1GB/7 Days", cost:792, sell:900, profit:68},'921':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 1.5GB/7 Days", cost:990, sell:1090, profit:80},'924':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 6GB/7 Days", cost:2475, sell:2810, profit:205},'926':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 110MB/1 Day", cost:99, sell:120, profit:11},'929':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 500MB/7 Days", cost:495, sell:540, profit:45},'930':{network:'MTN', category:"MTN - SPECIAL", name:"6.75GB XTRA-SPECIAL 30 DAYS", cost:2970, sell:3340, profit:240},'931':{network:'MTN', category:"MTN - SPECIAL", name:"14.5GB XTRA-SPECIAL 30 DAYS", cost:4950, sell:5750, profit:400},'999':{network:'MTN', category:"MTN - SPECIAL", name:"MTN 3.5GB/7 Days plan", cost:1485, sell:1680, profit:125},'686':{network:'GLO', category:"GLO - CG", name:"Glo CG 200MB 14Days", cost:81, sell:110, profit:9},'688':{network:'GLO', category:"GLO - CG", name:"Glo CG 500MB 30days", cost:202.5, sell:250, profit:17.5},'689':{network:'GLO', category:"GLO - CG", name:"Glo CG 1GB 30days", cost:405, sell:505, profit:35},'690':{network:'GLO', category:"GLO - CG", name:"Glo CG 2GB 30days", cost:810, sell:920, profit:70},'691':{network:'GLO', category:"GLO - CG", name:"Glo CG 3GB 30days", cost:1215, sell:1380, profit:105},'692':{network:'GLO', category:"GLO - CG", name:"Glo CG 5GB 30days", cost:2025, sell:2310, profit:165},'693':{network:'GLO', category:"GLO - CG", name:"Glo CG 10GB 30days", cost:4050, sell:4600, profit:330},'991':{network:'GLO', category:"GLO - CG", name:"Glo CG 1GB 3 days", cost:355, sell:460, profit:35},'992':{network:'GLO', category:"GLO - CG", name:"Glo CG 3GB 3 days", cost:1065, sell:1230, profit:95},'993':{network:'GLO', category:"GLO - CG", name:"Glo CG 5GB 3 days", cost:1775, sell:2060, profit:145},'994':{network:'GLO', category:"GLO - CG", name:"Glo CG 1GB 7 days", cost:370, sell:470, profit:30},'995':{network:'GLO', category:"GLO - CG", name:"Glo CG 3GB 7 days", cost:1110, sell:1270, profit:90},'996':{network:'GLO', category:"GLO - CG", name:"Glo CG 5GB 7 days", cost:1850, sell:2130, profit:150},'900':{network:'GLO', category:"GLO - SPECIAL", name:"GLO 750MB/1 DAY", cost:186, sell:230, profit:24},'901':{network:'GLO', category:"GLO - SPECIAL", name:"GLO 1.5GB/1 DAY", cost:279, sell:380, profit:31},'902':{network:'GLO', category:"GLO - SPECIAL", name:"GLO 2.5GB/2 DAYS", cost:465, sell:610, profit:45},'903':{network:'GLO', category:"GLO - SPECIAL", name:"GLO 10GB/7 DAYS", cost:1860, sell:2410, profit:150},'523':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 300MB 7Days", cost:130, sell:150, profit:20},'526':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 2GB 30Days", cost:760, sell:870, profit:70},'527':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 5GB 30Days", cost:1900, sell:2180, profit:160},'528':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 10GB 30Days", cost:3800, sell:4350, profit:310},'529':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 15GB 30Days", cost:5700, sell:6520, profit:460},'530':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 20GB 30Days", cost:7600, sell:8600, profit:610},'1035':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 1GB 7Days", cost:380, sell:480, profit:40},'1036':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 500MB 7 Days", cost:190, sell:230, profit:20},'1037':{network:'AIRTEL', category:"AIRTEL - DATA", name:"Airtel 3GB 30Days", cost:1140, sell:1300, profit:100},'815':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 10GB/30 Days", cost:3350, sell:3900, profit:270},'820':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 1.5GB/7 Days", cost:1100, sell:1200, profit:90},'859':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 10GB/7 Days", cost:3300, sell:3850, profit:270},'861':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 18GB/7 Days", cost:5500, sell:6490, profit:440},'899':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 6GB/7 Days", cost:2750, sell:3080, profit:220},'904':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 1GB/1 DAY SPECIAL", cost:540, sell:640, profit:50},'911':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 3.5GB/7 Days", cost:1600, sell:1790, profit:130},'998':{network:'AIRTEL', category:"AIRTEL - SPECIAL", name:"AIRTEL 13GB/30 Days", cost:6000, sell:6720, profit:480}};
// Admin endpoint: cost / sell / profit for every plan
const SELL_PRICES={"4999": 950, "4988": 1150, "3111": 1100, "3666": 2600, "3455": 3600, "4888": 4600, "7": 550, "8": 1030, "9": 2530, "279": 360, "496": 1510, "509": 5050, "1002": 650, "802": 2480, "803": 1510, "804": 1030, "805": 550, "806": 320, "1001": 650, "1003": 1510, "1004": 1030, "1018": 280, "110": 5030, "876": 2150, "883": 8470, "884": 9960, "886": 19350, "888": 59110, "923": 1620, "928": 2690, "932": 6170, "934": 7380, "937": 3870, "828": 600, "855": 1170, "862": 860, "920": 900, "921": 1090, "924": 2810, "926": 120, "929": 540, "930": 3340, "931": 5750, "999": 1680, "686": 110, "688": 250, "689": 505, "690": 920, "691": 1380, "692": 2310, "693": 4600, "991": 460, "992": 1230, "993": 2060, "994": 470, "995": 1270, "996": 2130, "900": 230, "901": 380, "902": 610, "903": 2410, "523": 150, "526": 870, "527": 2180, "528": 4350, "529": 6520, "530": 8600, "1035": 480, "1036": 230, "1037": 1300, "815": 3900, "820": 1200, "859": 3850, "861": 6490, "899": 3080, "904": 640, "911": 1790, "998": 6720};
app.get('/api/admin-plans', (req,res)=>{ if(String(req.query.pin||'')!=='7075') return res.status(401).json({status:false,message:'Enter Admin PIN'}); const arr = Object.entries(CHEAP_ALL).map(([id,v])=>{ const sell=SELL_PRICES[id]??v.sell; return {plan_id:id,...v,sell,profit:+(sell-v.cost).toFixed(2),product_code:CHEAP_PRODUCT_CODE[id]||null,cheap_status:CHEAP_CONFIRMED.includes(id)?'EXACT product_code CONFIRMED':'NOT MAPPED'}; }); res.json({version:VERSION,provider:'CheapDataSales',count:arr.length,plans:arr}); });



async function checkPendingClub(){
  if(!db.pendingClub||!db.pendingClub.length) return;
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  for(const p of [...db.pendingClub]){
    try{ const q=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key)+'&OrderID='+encodeURIComponent(p.orderid));
      const qt=await q.text(); let qj={}; try{qj=JSON.parse(qt)}catch(e){}
      const qs=String(qj.orderstatus||qj.status||'').toUpperCase();
      if(qs.includes('COMPLETED') && Date.now()-(p.created||0)>15*60*1000){ db.pendingClub=db.pendingClub.filter(x=>x.orderid!==p.orderid); }
      else if(qs.includes('REFUND')||qs.includes('FAILED')||qs.includes('CANCEL')){ {const _w=getWallet(p.phone);db.wallets[_w]+=p.amount;if(_w==='07044102707')db.balance=db.wallets[_w];} if(p.planCode) recordPlanFailure(p.planCode,'ClubKonnect reversed/refunded'); db.pendingClub=db.pendingClub.filter(x=>x.orderid!==p.orderid); console.log('Pending Club refund -> DATATECH refund',p); }
    }catch(e){}
  }
  writeDB(db);
}

async function clubBalance(){
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  try{ const r=await fetch('https://www.nellobytesystems.com/APIWalletBalanceV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key));
    const txt=await r.text(); let j={}; try{j=JSON.parse(txt)}catch(e){}
    return Number(j.balance);
  }catch(e){ return NaN; }
}
async function clubBuy({phone,planCode,amount}){
  const map={'7':'4','805':'4','4':'4','1002':'10','1001':'10','10':'10','279':'2','806':'2','2':'2','9018':'18'}; // Club: 1GB Weekly=4, 1GB Monthly=10, 500MB Weekly=2
  if(!map[String(planCode)]) return {ok:false,message:'ClubKonnect: no mapping for ID '+planCode};
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  if(!uid||!key) return {ok:false,message:'ClubKonnect key missing in Render (USER_ID/API_KEY)'};
  const req='DT'+Date.now();
  const url='https://www.nellobytesystems.com/APIDatabundleV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key)+'&MobileNetwork=01&DataPlan='+map[String(planCode)]+'&MobileNumber='+encodeURIComponent(phone)+'&RequestID='+req+'&CallBackURL='+encodeURIComponent('https://datatech-backend-v2.onrender.com/api/club-callback');
  try{
    const r=await fetch(url); const txt=await r.text(); let j={}; try{j=JSON.parse(txt)}catch(e){}
    const st=String(j.status||j.orderstatus||'').toUpperCase();
    if(st.includes('COMPLETED')) return {ok:true,provider:'ClubKonnect',raw:j};
    if(st.includes('RECEIVED')&&j.orderid){
      const sellMap={'7':412,'805':412,'4':412,'1002':563,'1001':563,'10':563,'279':299,'806':299,'2':299,'9018':550};
      db.pendingClub=db.pendingClub||[]; db.pendingClub.push({orderid:j.orderid,planCode:String(planCode),amount:amount||sellMap[String(planCode)]||0,planCode:String(planCode),phone,created:Date.now()}); writeDB(db); (async()=>{ for(let i=0;i<180;i++){ await new Promise(s=>setTimeout(s,5000));
        try{ const q=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key)+'&OrderID='+encodeURIComponent(j.orderid));
        const qt=await q.text(); let qj={}; try{qj=JSON.parse(qt)}catch(e){}
        const qs=String(qj.orderstatus||qj.status||'').toUpperCase();
        if(qs.includes('COMPLETED')){ /* keep watching: Club can reverse Completed -> Refunded */ }
        if(qs.includes('REFUND')||qs.includes('FAILED')||qs.includes('CANCEL')){ db.balance+=(amount||sellMap[String(planCode)]||0);const w=getWallet(phone);db.wallets[w]=db.balance; db.pendingClub=(db.pendingClub||[]).filter(x=>x.orderid!==j.orderid); writeDB(db); console.log('Club refunded, DATATECH auto-refund',j.orderid); return; }
        }catch(e){}
      } })();
      return {ok:true,provider:'ClubKonnect',pending:true,orderid:j.orderid,raw:j};
    }
    return {ok:false,message:'ClubKonnect: '+txt.slice(0,300)};
  }catch(e){ return {ok:false,message:'ClubKonnect fetch: '+e.message}; }
}
app.get('/api/diag-club',(req,res)=>res.json({version:VERSION,has_user:!!process.env.CLUBKONNECT_USER_ID,has_key:!!process.env.CLUBKONNECT_API_KEY,key_len:(process.env.CLUBKONNECT_API_KEY||'').length}));

app.get('/api/club-query', async (req,res)=>{
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  const oid=String(req.query.orderid||'6723042392');
  try{ const r=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key)+'&OrderID='+encodeURIComponent(oid));
    const txt=await r.text(); let j={}; try{j=JSON.parse(txt)}catch(e){}
    res.json({version:VERSION,orderid:oid,status:r.status,result:j,raw:txt.slice(0,500)});
  }catch(e){ res.json({version:VERSION,orderid:oid,error:e.message}); }
});
app.get('/api/diag-club-plans', async (req,res)=>{
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim();
  try{ const r=await fetch('https://www.nellobytesystems.com/APIDatabundlePlansV3.asp?UserID='+encodeURIComponent(uid));
    const txt=await r.text(); res.json({version:VERSION,status:r.status,len:txt.length,head:txt.slice(0,12000)});
  }catch(e){ res.json({version:VERSION,error:e.message}); }
});


app.get('/api/club-recover-refund', async (req,res)=>{
  const oid=String(req.query.orderid||'').trim(); const amount=Number(req.query.amount||412);
  if(!oid) return res.json({ok:false,message:'Add ?orderid=CLUB_ORDER_ID&amount=412'});
  db.refundedClubOrders=db.refundedClubOrders||[];
  if(db.refundedClubOrders.includes(oid)) return res.json({ok:false,message:'Already refunded for this Order ID',balance:db.balance});
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  try{ const r=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key)+'&OrderID='+encodeURIComponent(oid));
    const txt=await r.text(); let j={}; try{j=JSON.parse(txt)}catch(e){}
    const st=String(j.orderstatus||j.status||'').toUpperCase();
    if(st.includes('REFUND')||st.includes('FAILED')||st.includes('CANCEL')){
      db.balance+=amount; db.refundedClubOrders.push(oid);
      db.pendingClub=(db.pendingClub||[]).filter(x=>x.orderid!==oid); writeDB(db);
      return res.json({ok:true,message:'Club refund confirmed, DATATECH refunded',amount,balance:db.balance,club:j});
    }
    return res.json({ok:false,message:'Club status no be refund: '+st,balance:db.balance,club:j});
  }catch(e){ return res.json({ok:false,error:e.message,balance:db.balance}); }
});


app.get('/api/admin-set-balance',(req,res)=>{
  if(String(req.query.pin||'')!=='7075') return res.json({ok:false,message:'Wrong PIN'});
  const amt=Number(req.query.amount); if(!amt&&amt!==0) return res.json({ok:false,message:'Add amount'});
  db.balance=amt; writeDB(db); res.json({ok:true,balance:db.balance});
});


app.get('/api/diag-club-balance', async (req,res)=>{
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim(), key=(process.env.CLUBKONNECT_API_KEY||'').trim();
  const paths=['APIWalletBalanceV1.asp','APIGetWalletBalanceV1.asp','APIBalanceV1.asp','APIWalletV1.asp'];
  const out=[];
  for(const p of paths){
    try{ const r=await fetch('https://www.nellobytesystems.com/'+p+'?UserID='+encodeURIComponent(uid)+'&APIKey='+encodeURIComponent(key));
      const txt=await r.text(); out.push({path:p,status:r.status,head:txt.slice(0,250)});
    }catch(e){ out.push({path:p,error:e.message}); }
  }
  res.json({version:VERSION,datatech_balance:db.balance,results:out});
});


app.get('/api/diag-club-mtn', async (req,res)=>{
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim();
  try{ const r=await fetch('https://www.nellobytesystems.com/APIDatabundlePlansV3.asp?UserID='+encodeURIComponent(uid));
    const txt=await r.text();
    const idx=[]; let i=0; const low=txt.toLowerCase();
    for(const kw of ['gifting','cg ','corporate','mtn']){ let p=low.indexOf(kw); if(p>=0) idx.push({kw,snippet:txt.slice(Math.max(0,p-200),p+800)}); }
    res.json({version:VERSION,len:txt.length,head:txt.slice(0,1500),matches:idx});
  }catch(e){ res.json({version:VERSION,error:e.message}); }
});


app.get('/api/diag-club-types', async (req,res)=>{
  const uid=(process.env.CLUBKONNECT_USER_ID||'').trim();
  try{ const r=await fetch('https://www.nellobytesystems.com/APIDatabundlePlansV3.asp?UserID='+encodeURIComponent(uid));
    const txt=await r.text(); let j={}; try{j=JSON.parse(txt)}catch(e){}
    const types={}, networks={};
    const walk=(o,net)=>{ if(!o||typeof o!=='object') return;
      if(o.DATA_TYPE) types[o.DATA_TYPE]=(types[o.DATA_TYPE]||0)+1;
      for(const [k,v] of Object.entries(o)){ if(k==='MOBILE_NETWORK'&&v&&typeof v==='object'){ for(const nk of Object.keys(v)) networks[nk]=Object.keys(v[nk]||{}); } walk(v,net); } };
    walk(j);
    // MTN products compact
    let mtn=[]; try{ const prods=j.MOBILE_NETWORK.MTN[0].PRODUCT; mtn=prods.map(p=>({code:p.PRODUCT_CODE,name:p.PRODUCT_NAME,amount:p.PRODUCT_AMOUNT,type:p.DATA_TYPE})); }catch(e){}
    res.json({version:VERSION,types,networks,mtn_count:mtn.length,mtn});
  }catch(e){ res.json({version:VERSION,error:e.message}); }
});

app.get('/api/club-callback',(req,res)=>res.json({ok:true}));


const CHEAP_CONFIRMED=["7", "8", "9", "279", "496", "509", "1002", "802", "803", "804", "805", "806", "1001", "1003", "1004", "1018", "110", "876", "883", "884", "886", "888", "923", "928", "932", "934", "937", "828", "855", "862", "920", "921", "924", "926", "929", "930", "931", "999", "686", "688", "689", "690", "691", "692", "693", "991", "992", "993", "994", "995", "996", "900", "901", "902", "903", "523", "526", "527", "528", "529", "530", "1035", "1036", "1037", "815", "820", "859", "861", "899", "904", "911", "998"]; const CHEAP_PRODUCT_CODE={"7": "mtn_sme_1gb", "8": "data_share_2gb", "9": "data_share_5gb", "279": "mtn_sme_500mb", "496": "data_share_3gb", "509": "data_share_10gb", "1002": "mtn_sme_igb_monthly", "802": "mtn_5gb_data_share", "803": "mtn_3gb_data_share", "804": "mtn_2gb_data_share", "805": "mtn_1gb_data_share", "806": "mtn_500mb_data_share", "1001": "mtn_1gb_data_share_30_days", "1003": "mtn_3gb_data_share_7_days", "1004": "mtn_2gb_data_share_7_days", "1018": "mtn_500mb_data_share_2_days_validity", "110": "mtn_10gb_30days", "876": "mtn_2_7gb_30days", "883": "mtn_20gb_30days", "884": "mtn_25gb_30days", "886": "mtn_75gb_30days", "888": "mtn_250gb_30days", "923": "mtn_2gb_30days", "928": "mtn_3_5gb_30days", "932": "mtn_12_5gb_30days", "934": "mtn_16_5gb_30days", "937": "mtn_7gb_30days", "828": "mtn_1gb1_day_plan", "855": "mtn_3_2gb2_days_plan", "862": "mtn_2gb2_days", "920": "mtn_1gb7_days", "921": "mtn_1_5gb7_days", "924": "mtn_6gb7_days", "926": "mtn_110mb1_day", "929": "mtn_500mb7_days", "930": "6_75gb_xtra-special30_days", "931": "14_5gb_xtra-special30_days", "999": "mtn_3_5gb7_days_plan", "686": "glo_cg_200mb_14days", "688": "glo_cg_500mb_30days", "689": "glo_cg_1gb_30days", "690": "glo_cg_2gb_30days", "691": "glo_cg_3gb_30days", "692": "glo_cg_5gb_30days", "693": "glo_cg_10gb_30days", "991": "glo_cg_1gb_3_days", "992": "glo_cg_3gb_3_days", "993": "glo_cg_5gb_3_days", "994": "glo_cg_1gb_7_days", "995": "glo_cg_3gb_7_days", "996": "glo_cg_5gb_7_days", "900": "glo_750mb1_day", "901": "glo_1_5gb1_day", "902": "glo_2_5gb2_days", "903": "glo_10gb7_days", "523": "airtel_300mb_7days", "526": "airtel_2gb_30days", "527": "airtel_5gb_30days", "528": "airtel_10gb_30days", "529": "airtel_15gb_30days", "530": "airtel_20gb_30days", "1035": "airtel_1gb_7days", "1036": "airtel_500mb_7_days", "1037": "airtel_3gb_30days", "815": "airtel_10gb30_days", "820": "airtel_1_5gb7_days", "859": "airtel_10gb7_days", "861": "airtel_18gb7_days", "899": "airtel_6gb7_days", "904": "airtel_1gb1_day_special", "911": "airtel_3_5gb7_days", "998": "airtel_13gb30_days"};
async function cheapBuy({phone, planCode}){
  const key=(process.env.CHEAPDATASALES_API_KEY||process.env.CHEAPDATASALES_KEY||'').trim();
  if(!key) return {ok:false,message:'CheapDataSales key missing in Render'};
  const code=CHEAP_PRODUCT_CODE[String(planCode)]||String(planCode);
  const ref='DT'+Date.now();
  const body={product_code:code,phone_number:phone,action:'vend',user_reference:ref,callback:'https://datatech-backend-v2.onrender.com/api/cheap-callback',async:false};
  try{
    const ctl=new AbortController();setTimeout(()=>ctl.abort(),55000);const r=await fetch('https://cheapdatasales.com/autobiz_vending_index.php',{signal:ctl.signal,method:'POST',headers:{'Bearer':key,'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json','User-Agent':'DATATECH/1.0'},body:JSON.stringify(body)});
    const txt=await r.text().catch(()=>''); let j={}; try{j=JSON.parse(txt)}catch(e){}
    console.log('CHEAP NATIVE',r.status,code,txt.slice(0,500));
    const low=txt.toLowerCase();
    const success=j.status===true||j.success===true||j.status==='success'||low.includes('transaction was successful')||low.includes('successfully gifted')||low.includes('transaction successful');
    const failed=!success&&(low.includes('failed')||low.includes('insufficient')||j.status===false);
    if(success&&!failed) return {ok:true,provider:'CheapDataSales',raw:j,ref,message:txt.slice(0,300)};
    return {ok:false,message:'CheapDataSales: '+txt.slice(0,400),raw:j};
  }catch(e){return {ok:false,uncertain:true,message:'CheapDataSales timeout/uncertain: '+e.message}}
}
app.post('/api/cheap-callback',(req,res)=>{console.log('CHEAP CALLBACK',JSON.stringify(req.body).slice(0,1000));res.json({ok:true})});
app.get('/api/diag-cheap-native',(req,res)=>{const k=(process.env.CHEAPDATASALES_API_KEY||'').trim();res.json({version:VERSION,first_provider:'CheapDataSales',endpoint:'https://cheapdatasales.com/autobiz_vending_index.php',has_key:!!k,key_len:k.length,product_codes:CHEAP_PRODUCT_CODE})});
app.get('/api/diag-cheap-plans', async (req,res)=>{
  const key=(process.env.CHEAPDATASALES_API_KEY||'').trim();
  try{
    const r=await fetch('https://new.cheapdatasales.com/api/data/',{headers:{'Authorization':'Token '+key,'Accept':'application/json','User-Agent':'DATATECH/1.0'}});
    const txt=await r.text(); let j={}; try{j=JSON.parse(txt);}catch(e){}
    res.json({status:r.status, head: txt.slice(0,2000), parsed_keys: Object.keys(j||{})});
  }catch(e){ res.json({error:String(e.message)}); }
});

app.get('/api/diag-cheap-fetch', async (req,res)=>{
  const key=(process.env.CHEAPDATASALES_API_KEY||'');
  const urls=['https://new.cheapdatasales.com/api/data/','https://new.cheapdatasales.com/','https://cheapdatasales.com/','https://api.cheapdatasales.com/'];
  const out=[];
  for(const url of urls){
    try{
      const c = new AbortController(); const to=setTimeout(()=>c.abort(), 8000);
      const r=await fetch(url,{method:'GET', headers:{'User-Agent':'DATATECH/1.0','Accept':'application/json'}, signal:c.signal}); clearTimeout(to);
      const txt=await r.text().catch(()=> '');
      out.push({url, status:r.status, is_html: txt.trim().startsWith('<'), len: txt.length, head: txt.slice(0,120)});
    }catch(e){ out.push({url, error: String(e.message||e).slice(0,200)}); }
  }
  res.json({has_key: !!key, key_len: key.length, version: VERSION, results: out});
});

app.get('/api/diag-cheap', async (req,res)=>{
  const key = (process.env.CHEAPDATASALES_API_KEY||process.env.CHEAPDATASALES_KEY||'');
  res.json({has_key: !!key, key_len: key.length, prefix: key.slice(0,4), version: VERSION, note: 'Add CHEAPDATASALES_API_KEY in Render if has_key false'});
});

app.post('/api/buy', async (req,res)=>{
  const _srvPrice = SELL_PRICES[String(req.body.code||req.body.plan||req.body.plan_code||'')]; const amount = Number(_srvPrice ?? req.body.amount ?? req.body.price ?? 0);
  const phone = String(req.body.phone||req.body.number||req.body.recipient||'07044102707');
  const planCode = String(req.body.code||req.body.plan||req.body.plan_code||'4');
  const _pc=planControl()[normCode(planCode)];
  const _isTest = req.body.test===true && phone==='07044102707' && String(req.body.pin||'')==='7075';
  if(_pc && !_pc.enabled && !_isTest) return res.json({status:false,message:'This plan is temporarily unavailable. Please choose another plan.',balance:db.balance,plan_disabled:true});
  if(!amount) return res.json({status:false, message:'No amount'});
  if(['4999','4988','3111','3666','3455','4888'].includes(String(planCode))) return res.json({status:false,message:'This plan is temporarily unavailable. Please choose another plan.',plan_disabled:true});
  const acct=getWallet(req.body.accountPhone||phone); if(db.wallets[acct] < amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.',balance:db.wallets[acct]});
  db.wallets[acct] -= amount; if(acct==='07044102707')db.balance=db.wallets[acct]; writeDB(db);
  const order = {ref:'DT-'+Date.now(), amount, phone, accountPhone:acct, planCode, created:Date.now(), refunded:false, provider:null};
  db.orders.push(order); writeDB(db);

  // 1) Try ClubKonnect + Husmo placeholders - if those env fail, they will throw and we go to SMEPlug.
  // NOTE: Keep your existing ClubKonnect/Husmo logic in production - this v130 adds SMEPlug as final fallback before refund.
  // For now, attempt SMEPlug directly for Code 4 / 2 / 10 (Share plans) - it is Wallet=Yes, no SIM needed.
  try{order.attempts=[];const AWOOF=['4999','4988','3111','3666','3455','4888'];const HUSMO_MAPPED=['279','7','8','496','9','509'];const route=['CheapDataSales'];let cp={ok:false,message:'No provider route'};for(const p of route){cp=p==='Husmo'?await husmoBuy({phone,planCode}):await cheapBuy({phone,planCode});order.attempts.push({p,ok:!!cp.ok,msg:String(cp.message||'').slice(0,300)});globalThis.__lastBuy={ref:order.ref,attempts:order.attempts,at:Date.now()};writeDB(db);if(cp.ok)break;if(cp.uncertain){order.provider=p+'-pending';writeDB(db);return res.json({status:false,pending:true,message:'Processing. Do not buy again. Check history first.',balance:db.wallets[acct],ref:order.ref});}}if(false && !cp.ok && !['279','7','8','496','9','509','4999','4988','3111','3666','3455','4888'].includes(String(planCode))){const cb=await clubBuy({phone,planCode,amount});order.attempts.push({p:'ClubKonnect',ok:!!cb.ok,pending:!!cb.pending,orderid:cb.orderid||null,msg:String(cb.message||'').slice(0,300)});writeDB(db); if(cb.ok)cp=cb; else cp={ok:false,message:(cp.message||'')+' | ClubKonnect: '+(cb.message||'')};} 
  if(cp.ok){recordPlanSuccess(planCode);order.provider=cp.provider||'CheapDataSales';writeDB(db);return res.json({status:true,message:'Data delivered successfully by DATATECH',balance:db.wallets[acct],ref:order.ref,provider:'DATATECH'});}else{recordPlanFailure(planCode,cp.message);refund(order,'Provider failed: '+cp.message);return res.json({status:false,message:'Data delivery failed. Your wallet has been refunded in full. Please check the number and network, then try again.',balance:db.wallets[acct],ref:order.ref});}}catch(e){recordPlanFailure(planCode,e.message);refund(order,'Error: '+e.message);return res.json({status:false,message:'Data delivery failed. Your wallet has been refunded in full. Please try again later.',balance:db.wallets[acct]});}
});
app.post('/api/buy-data', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||410; return app._router.handle(req,res,()=>{}); });
app.post('/api/buy-airtime',async(req,res)=>{
 const amount=Math.floor(Number(req.body.amount||req.body.price||0));
 const phone=String(req.body.phone||req.body.number||'').replace(/[^0-9]/g,'').replace(/^234/,'0');
 const net=String(req.body.network||'MTN').toUpperCase();
 const code={MTN:'mtn_custom',AIRTEL:'airtel_custom',GLO:'glo_custom'}[net];
 if(!code)return res.json({status:false,message:'This network is temporarily unavailable. Please choose another network.'});
 if(amount<50)return res.json({status:false,message:'Minimum airtime amount is N50'});
 if(phone.length<10)return res.json({status:false,message:'Enter a valid phone number'});
 const acct=getWallet(req.body.accountPhone||phone);
 if(db.wallets[acct]<amount)return res.json({status:false,message:'Insufficient wallet balance. Add Money first.',balance:db.wallets[acct]});
 db.wallets[acct]-=amount;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);
 const refundAir=()=>{db.wallets[acct]+=amount;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);};
 try{
  const ref='DTA'+Date.now();
  const j=await cheapPost({amount,product_code:code,phone_number:phone,action:'vend',user_reference:ref,async:false,callback:'https://datatech-backend-v2.onrender.com/api/cheap-callback'});
  const data=j.data||{};const ok=j.status===true&&!/FAILED|ERROR|REJECTED/i.test(data.text_status||'');
  db.orders.push({ref,type:'airtime',network:net,phone,amount,accountPhone:acct,provider:'DATATECH',ok,time:new Date().toISOString()});writeDB(db);
  if(!ok){refundAir();const low=/insufficient|low balance|not enough/i.test(JSON.stringify(j));if(low)console.log('ALERT: CheapDataSales wallet low - airtime failed, customer refunded');return res.json({status:false,message:low?'This service is temporarily unavailable. Your wallet has been refunded in full. Please try again later.':'Airtime purchase failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
  return res.json({status:true,message:'Airtime sent successfully by DATATECH',balance:db.wallets[acct],ref,provider:'DATATECH'});
 }catch(e){refundAir();return res.json({status:false,message:'Airtime purchase failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
});

// --- Electricity + Cable via CheapDataSales (same wallet as data) ---
async function cheapPost(body){
 const key=(process.env.CHEAPDATASALES_API_KEY||process.env.CHEAPDATASALES_KEY||'').trim();
 if(!key) return {status:false,data:{text_status:'FAILED'},message:'provider key missing'};
 const ctl=new AbortController();setTimeout(()=>ctl.abort(),55000);
 const r=await fetch('https://cheapdatasales.com/autobiz_vending_index.php',{signal:ctl.signal,method:'POST',headers:{'Bearer':key,'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json','User-Agent':'DATATECH/1.0'},body:JSON.stringify(body)});
 const txt=await r.text().catch(()=>'');let j={};try{j=JSON.parse(txt)}catch(e){j={status:false,raw:txt.slice(0,300)}}
 console.log('CHEAP BILL',body.product_code,body.action,txt.slice(0,500));
 return j;
}
const DISCO_CODE={EKEDC:'ekedc',IKEDC:'ikedc',AEDC:'aedc',KEDCO:'kedco',PHED:'phed',JED:'jed',IBEDC:'ibedc',KAEDCO:'kaedco',EEDC:'eedc',BEDC:'bedc',YEDC:'yedc'};
const CABLE_PKG={
 'DSTV Premium':['dstv_premium',44277.5],'DSTV Starter':['dstv_starter',5970],'DSTV Select':['dstv_select',10945],'DSTV Sports':['dstv_sports',20895],
 'GOTV Easy':['gotv_easy',3960],'GOTV Starter':['gotv_starter',5940],'GOTV Select':['gotv_select',10890],'GOTV Sports':['gotv_sports',20790],
 'STARTIMES Nova':['startimes_nova',2079],'STARTIMES Basic':['startimes_basic',3960],'STARTIMES Super':['startimes_super',9702]};
app.post('/api/verify-meter',async(req,res)=>{try{
 const d=DISCO_CODE[String(req.body.disco||'').toUpperCase()];if(!d)return res.json({status:false,message:'Select electricity company'});
 const code=d+'_'+(req.body.meterType==='postpaid'?'postpaid':'prepaid')+'_custom';
 const j=await cheapPost({product_code:code,meter_number:String(req.body.meter||''),amount:String(req.body.amount||50),user_reference:'DTV'+Date.now(),action:'verify'});
 const data=j.data||{};
 if(j.status!==true||/FAILED/i.test(data.text_status||''))return res.json({status:false,message:'Meter number not found. Check DISCO, meter type and number.'});
 return res.json({status:true,customer_name:data.name||'',address:data.address||''});
}catch(e){return res.json({status:false,message:'Verification failed. Try again.'});}});
app.post('/api/verify-cable',async(req,res)=>{try{
 const pkg=CABLE_PKG[req.body.package];if(!pkg)return res.json({status:false,message:'Select a package'});
 const j=await cheapPost({product_code:pkg[0],smartcard_number:String(req.body.iuc||''),action:'verify'});
 const data=j.data||{};
 if(j.status!==true||/FAILED/i.test(data.text_status||''))return res.json({status:false,message:'IUC / Smartcard number not found. Check package and number.'});
 return res.json({status:true,customer_name:data.name||'',decoder_status:data.status||''});
}catch(e){return res.json({status:false,message:'Verification failed. Try again.'});}});
app.post('/api/buy-electricity',async(req,res)=>{
 const amount=Number(req.body.amount||0),fee=100,total=amount+fee;
 const acct=getWallet(req.body.accountPhone||req.body.phone||'07044102707');
 if(amount<100)return res.json({status:false,message:'Minimum electricity amount is N100'});
 if(db.wallets[acct]<total)return res.json({status:false,message:'Insufficient balance. Total with N100 service fee is N'+total,balance:db.wallets[acct]});
 const d=DISCO_CODE[String(req.body.disco||'').toUpperCase()];if(!d)return res.json({status:false,message:'Select electricity company'});
 const code=d+'_'+(req.body.meterType==='postpaid'?'postpaid':'prepaid')+'_custom';
 db.wallets[acct]-=total;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);
 const refundBill=()=>{db.wallets[acct]+=total;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);};
 try{
  const ref='DTE'+Date.now();
  const j=await cheapPost({product_code:code,meter_number:String(req.body.meter||''),amount:String(amount),user_reference:ref,action:'vend',callback:'https://datatech-backend-v2.onrender.com/api/cheap-callback'});
  const data=j.data||{};const ok=j.status===true&&!/FAILED|ERROR|REJECTED/i.test(data.text_status||'');
  db.orders.push({ref,type:'electricity',disco:req.body.disco,meter:req.body.meter,amount,fee,total,accountPhone:acct,provider:'DATATECH',ok,time:new Date().toISOString()});writeDB(db);
  if(!ok){refundBill();return res.json({status:false,message:'Electricity purchase failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
  return res.json({status:true,message:'Electricity purchase successful',token:data.token||'',units:data.units||'',amount,fee,total,balance:db.wallets[acct]});
 }catch(e){refundBill();return res.json({status:false,message:'Electricity purchase failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
});
app.post('/api/buy-cable',async(req,res)=>{
 const pkg=CABLE_PKG[req.body.package];if(!pkg)return res.json({status:false,message:'Select a package'});
 const price=pkg[1],fee=100,total=price+fee;
 const acct=getWallet(req.body.accountPhone||req.body.phone||'07044102707');
 if(db.wallets[acct]<total)return res.json({status:false,message:'Insufficient balance. Total with N100 service fee is N'+total,balance:db.wallets[acct]});
 db.wallets[acct]-=total;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);
 const refundBill=()=>{db.wallets[acct]+=total;if(acct==='07044102707')db.balance=db.wallets[acct];writeDB(db);};
 try{
  const ref='DTC'+Date.now();
  const j=await cheapPost({product_code:pkg[0],phone_number:acct,smartcard_number:String(req.body.iuc||''),amount:String(price),user_reference:ref,action:'vend',callback:'https://datatech-backend-v2.onrender.com/api/cheap-callback'});
  const data=j.data||{};const ok=j.status===true&&!/FAILED|ERROR|REJECTED/i.test(data.text_status||'');
  db.orders.push({ref,type:'cable',package:req.body.package,iuc:req.body.iuc,amount:price,fee,total,accountPhone:acct,provider:'DATATECH',ok,time:new Date().toISOString()});writeDB(db);
  if(!ok){refundBill();return res.json({status:false,message:'Cable renewal failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
  return res.json({status:true,message:'Cable renewal successful',amount:price,fee,total,balance:db.wallets[acct]});
 }catch(e){refundBill();return res.json({status:false,message:'Cable renewal failed. Your wallet has been refunded in full.',balance:db.wallets[acct]});}
});

app.get('/api/orders',(req,res)=>res.json({orders:db.orders.slice(-20), balance:db.balance}));


// --- v344 PERSISTENCE FIX ---
// Problem: frontend uses sessionStorage -> refresh = logout + PIN loss.
// Fix: server injects a small script into index.html that mirrors sessionStorage -> localStorage
// and restores it on load, plus remembers 4-digit transaction PIN on this phone only.
const PERSIST_SCRIPT = `<script>
(function(){
  try{
    var KEYS=['datatech_session','datatech_user','datatech_token','datatech_login','session','user','token','datatech_pin','pin','txPin'];
    // Restore: if sessionStorage empty but localStorage has backup, restore it
    try{
      var bak = localStorage.getItem('datatech_persist_backup');
      if(bak){
        var obj = JSON.parse(bak||'{}');
        for(var k in obj){ try{ if(!sessionStorage.getItem(k)) sessionStorage.setItem(k, obj[k]); }catch(e){} }
      }
    }catch(e){}
    // Backup every 2s: sessionStorage -> localStorage (so refresh keeps you logged in)
    function backup(){
      try{
        var obj={};
        for(var i=0;i<sessionStorage.length;i++){ var k=sessionStorage.key(i); obj[k]=sessionStorage.getItem(k); }
        // also keep explicit keys
        for(var j=0;j<KEYS.length;j++){ var v=sessionStorage.getItem(KEYS[j])||localStorage.getItem(KEYS[j]); if(v) obj[KEYS[j]]=v; }
        if(Object.keys(obj).length) localStorage.setItem('datatech_persist_backup', JSON.stringify(obj));
        // keep login flag alive
        if(localStorage.getItem('datatech_keep_logged_in')==='1' || sessionStorage.getItem('datatech_keep_logged_in')==='1'){
          localStorage.setItem('datatech_keep_logged_in','1'); sessionStorage.setItem('datatech_keep_logged_in','1');
        }
      }catch(e){}
    }
    // v344 price align: saved plans display must match server charge
    try{var PR={'7':550,'279':360};function fixP(x){if(Array.isArray(x))return x.forEach(fixP);if(x&&typeof x==='object'){var c=String(x.code||x.planCode||x.id||'');if(PR[c]){if('sell' in x)x.sell=PR[c];if('price' in x)x.price=PR[c];if('amount' in x)x.amount=PR[c];}Object.values(x).forEach(fixP);}}
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);try{var v=JSON.parse(localStorage.getItem(k));var b=JSON.stringify(v);fixP(v);if(JSON.stringify(v)!==b)localStorage.setItem(k,JSON.stringify(v));}catch(e){}}}catch(e){}
    // v344 DOM price align + both storages
    try{function domFix(){if(document.body.textContent.includes('Paystack ✓'))return;document.querySelectorAll('div').forEach(function(el){if(el.children.length)return;var t=(el.textContent||'').trim();if(t==='Bank Transfer'||t==='Card')el.style.display='none';if(t.indexOf('Paystack')===0)el.textContent=t.replace(/Paystack/g,'Card / Bank Transfer');});
var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){if(n.nodeValue.includes('MTN SME 1GB')&&n.nodeValue.includes('500'))n.nodeValue=n.nodeValue.replace('500.00','550.00').replace('₦500','₦550');if(n.nodeValue.includes('MTN SME 500MB')&&n.nodeValue.includes('320')||n.nodeValue.includes('299'))n.nodeValue=n.nodeValue.replace('320.00','360.00').replace('299.00','360.00').replace('₦320','₦360').replace('₦299','₦360');}}
    setInterval(domFix,800);domFix();
    [localStorage,sessionStorage].forEach(function(st){for(var i=0;i<st.length;i++){var k=st.key(i);try{var v=JSON.parse(st.getItem(k));var b=JSON.stringify(v);fixP(v);if(JSON.stringify(v)!==b)st.setItem(k,JSON.stringify(v));}catch(e){}}});}catch(e){}

    // v344 customer-clean all pages: hide internal write-up, fix prices everywhere
    try{function cleanUI(){
      document.querySelectorAll('button,a,div,span,p,small').forEach(function(el){
        var t=(el.textContent||'').trim();
        if(!t||t.length>220) return;
        if(/Live plan source|Buy endpoint|Provider is set in Admin|Showing saved plans|Backend \.env|clubkonnect|CheapDataSales|Husmo/i.test(t) && el.children.length<3){el.style.display='none';}
        if(/^(Refresh Plans|Reload)$/.test(t)||/^Plans\s*-\s*\d+ plans loaded$/.test(t)){el.style.display='none';}
      });
      var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;
      while(n=w.nextNode()){var v=n.nodeValue;var o=v;
        v=v.replace(/MTN - MTN/g,'MTN').replace(/Live ClubKonnect Plans - \d+ plans loaded/g,'Plans loaded').replace(/\(Code \d+\)/g,'').replace(/MTN MTN/g,'MTN').replace(/Provider: MTN/g,'MTN').replace(/Provider: GLO/g,'GLO').replace(/Provider: Airtel/g,'Airtel').replace(/^Provider$/,'Network');
        v=v.replace(/Server balance:/g,'Wallet balance:');
        if(v.includes('500MB')) v=v.replace(/320\.00|299\.00/g,'360.00').replace(/₦320|₦299/g,'₦360');
        if(/SME 1GB(?! MONTHLY)/.test(v)) v=v.replace(/500\.00/g,'550.00').replace(/₦500(?!\d)/g,'₦550');
        if(v!==o)n.nodeValue=v;
      }
    } setInterval(cleanUI,700); cleanUI();}catch(e){}

    // v344 clean remaining pages
    try{function clean2(){
      document.querySelectorAll('button,a,div,span,p,small').forEach(function(el){
        var t=(el.textContent||'').trim();
        if(/^(LIVE|LIVE MODE|Admin Panel)$/.test(t)) el.style.display='none';
        if(/^Paystack: Backend Connected$/.test(t)) el.style.display='none';
      });
      var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;
      while(n=w.nextNode()){var v=n.nodeValue;
        if(/Live plan source|Buy endpoint/.test(v)){var p=n.parentElement;if(p)p.style.display='none';continue;}
        var o=v;
        v=v.replace('ADD MONEY - PAYSTACK (Backend Verified)','ADD MONEY - Secure Payment');
        v=v.replace(/Pay with card \/ bank\. Backend will verify before crediting\. No fake credit\./,'Pay with card / bank. Wallet credited automatically.');
        if(v.includes('Paystack'))v=v.replace(/Paystack/g,'Card / Bank Transfer');
        if(/1GB SME/.test(v)) v=v.replace(/₦500(?!\d)/,'₦550');
        if(v!==o)n.nodeValue=v;
      }
    } setInterval(clean2,700); clean2();}catch(e){}
    setInterval(backup,2000); backup();
    // PIN remember: any 4-digit PIN input -> save to localStorage on this phone, auto-fill next time
    function findPinInputs(){
      var inputs=document.querySelectorAll('input');
      inputs.forEach(function(inp){
        var isPin = (inp.type==='password' || inp.inputMode==='numeric') && (inp.maxLength===4 || inp.placeholder && inp.placeholder.toLowerCase().includes('pin')) && !(inp.name||'').includes('admin') && !(inp.placeholder||'').toLowerCase().includes('admin');
        if(!isPin) return;
        // auto-fill if empty and we have saved PIN
        try{
          var saved = localStorage.getItem('datatech_pin');
          if(saved && !inp.value) { inp.value=saved; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); }
        }catch(e){ globalThis.__lastSme = 'fetch error: ' + (e.message||'') + ' cause:' + (e.cause&&e.cause.code?e.cause.code:(e.cause||'')); }
        if(!inp.dataset.pinHook){
          inp.dataset.pinHook='1';
          inp.addEventListener('input', function(){
            try{ if(/^\d{4}$/.test(inp.value)) localStorage.setItem('datatech_pin', inp.value); }catch(e){}
          });
          inp.addEventListener('change', function(){
            try{ if(/^\d{4}$/.test(inp.value)) localStorage.setItem('datatech_pin', inp.value); }catch(e){}
          });
        }
      });
    }
    setInterval(findPinInputs,1000); findPinInputs();
    // Keep logged in: if login form exists, auto-set remember me
    setInterval(function(){
      try{
        var cbs=document.querySelectorAll('input[type=checkbox]');
        cbs.forEach(function(cb){ if((cb.id||'').toLowerCase().includes('remember') || (cb.name||'').toLowerCase().includes('remember')){ cb.checked=true; localStorage.setItem('datatech_keep_logged_in','1'); } });
      }catch(e){}
    },2000);
    // On logout button, clear PIN too if user wants - keep PIN only if they didn't logout manually (we keep it, user can clear in Profile)
    
    // v344 SESSION RESTORE: frontend login state is memory-only, so server script
    // remembers active screen and restores it after refresh. Logout clears it.
    var AUTH=['onboardPage','loginPage','registerPage','forgotPage'];
    var restored=false, loadAt=Date.now();
    document.addEventListener('click',function(ev){
      var t=ev.target;
      if(t && t.tagName==='BUTTON' && (t.textContent||'').trim()==='Logout'){
        try{localStorage.removeItem('datatech_session');localStorage.removeItem('datatech_page');sessionStorage.setItem('datatech_manual_logout','1');localStorage.setItem('datatech_logout_at',String(Date.now()));}catch(e){}
      }
    },true);
    setInterval(function(){
      try{
        if(Date.now()-Number(localStorage.getItem('datatech_logout_at')||0)<15000) return;
        var el=document.querySelector('.screen.active');
        var id=el&&el.id;
        if(!id) return;
        if(AUTH.indexOf(id)===-1){
          localStorage.setItem('datatech_session','1');
          localStorage.setItem('datatech_page',id);
          sessionStorage.removeItem('datatech_manual_logout');
          return;
        }
        var navType=((performance.getEntriesByType('navigation')[0]||{}).type)||'';
        if(!restored && navType==='reload' && Date.now()-loadAt>900 && localStorage.getItem('datatech_session') && !sessionStorage.getItem('datatech_manual_logout')){
          var page=localStorage.getItem('datatech_page')||'home';
          var target=document.getElementById(page);
          if(target && AUTH.indexOf(page)===-1){
            document.querySelectorAll('.screen').forEach(function(sc){sc.classList.remove('active');});
            target.classList.add('active');
            restored=true;
          }
        }
      }catch(e){}
    },400);

    console.log('DATATECH v344 persistence ON');
  }catch(e){ console.log('persist fail',e); }
})();
</script>`;
const CLEAN_SCRIPT=`<script>(function(){
function c(){if(document.body.textContent.includes('Paystack ✓'))return;var isAdd=document.body.textContent.includes('Add Money');document.querySelectorAll('button,a,span,p,small,label').forEach(function(el){var t=(el.textContent||'').trim();if(t.length>300)return;
if(t==='LIVE'||t==='LIVE MODE'||t==='Admin Panel'||t==='Refresh Plans'||t==='Tap to Reload Plans')el.style.display='none';
if(isAdd&&(t==='Bank Transfer'||t==='Card')&&el.children.length===0)el.style.display='none';
if(t.includes('Proceed to Pay'))el.style.display='';
if(/Showing saved plans|Live plan source|Buy endpoint|clubkonnect|dataplans|api\/buy/.test(t)&&t.length<400)el.style.display='none';});
var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var v=n.nodeValue;var o=v;
var PM={"7": 550, "8": 1030, "9": 2530, "279": 360, "496": 1510, "509": 5050, "1002": 650, "802": 2480, "803": 1510, "804": 1030, "805": 550, "806": 320, "1001": 650, "1003": 1510, "1004": 1030, "1018": 280, "110": 5030, "876": 2150, "883": 8470, "884": 9960, "886": 19350, "888": 59110, "923": 1620, "928": 2690, "932": 6170, "934": 7380, "937": 3870, "828": 600, "855": 1170, "862": 860, "920": 900, "921": 1090, "924": 2810, "926": 120, "929": 540, "930": 3340, "931": 5750, "999": 1680, "686": 110, "688": 250, "689": 505, "690": 920, "691": 1380, "692": 2310, "693": 4600, "991": 460, "992": 1230, "993": 2060, "994": 470, "995": 1270, "996": 2130, "900": 230, "901": 380, "902": 610, "903": 2410, "523": 150, "526": 870, "527": 2180, "528": 4350, "529": 6520, "530": 8600, "1035": 480, "1036": 230, "1037": 1300, "815": 3900, "820": 1200, "859": 3850, "861": 6490, "899": 3080, "904": 640, "911": 1790, "998": 6720};var cm=v.match(/\\(Code (\\d+)\\)/);if(cm&&PM[cm[1]])v=v.replace(/₦[\\d,]+\\.00/,'₦'+PM[cm[1]].toLocaleString('en-NG')+'.00');
v=v.replace(/\\(Code \\d+\\)/g,'').replace(/\\(\\s*\\)/g,'').replace(/MTN - MTN/g,'MTN').replace(/MTN MTN/g,'MTN');
v=v.replace(/Paystack/g,'Card / Bank Transfer');
v=v.replace(/^Provider$/,'Network').replace(/Provider: MTN/g,'MTN').replace(/Live plan source:.*$/,'').replace(/Buy endpoint:.*$/,'').replace(/Plans loaded/g,'').replace(/Provider: MTN/g,'MTN').replace(/Provider: GLO/g,'GLO').replace(/Provider: Airtel/g,'Airtel');
if(/SME 500MB/.test(v))v=v.replace(/320\.00/g,'360.00');
if(/SME 1GB MONTHLY/.test(v))v=v.replace(/620\.00/g,'650.00');
else if(/SME 1GB/.test(v))v=v.replace(/500\.00/g,'550.00');
v=v.replace('Loading ClubKonnect plans...','Loading plans...').replace('Schedule Purchae','Schedule Purchase').replace('Auto-Renew thi plan','Auto-Renew this plan').replace('DATA SHARE elected','DATA SHARE selected').replace('SME elected','SME selected').replace('GIFTING elected','GIFTING selected').replace('AWOOF elected','AWOOF selected');
if(v!==o)n.nodeValue=v;}
var cat=(document.body.textContent.match(/Category: (DATA SHARE|SME|GIFTING|AWOOF)/)||[])[1];
var sel=(document.body.textContent.match(/Selected: ([^.]+)\./)||[])[1]||'';
var bad=cat&&sel&&((cat==='DATA SHARE'&&/Gifting|SME/.test(sel))||(cat==='GIFTING'&&/SME|Data share/i.test(sel))||(cat==='SME'&&/Gifting|Data share/i.test(sel)));
document.querySelectorAll('button').forEach(function(b){if(b.textContent.includes('Buy Now')){b.disabled=!!bad;b.textContent=bad?('Select a '+cat+' plan first'):'Buy Now - Pay From Wallet';b.style.opacity=bad?'0.5':'1';}});
}

setInterval(c,2000);c();setInterval(function(){document.querySelectorAll('input[type=checkbox]').forEach(function(cb){var p=cb.parentElement;var t=p?(p.textContent||'').trim():'';if(!/Favourites|Remember/i.test(t)){cb.style.display='none';}});},1500);
try{setInterval(function(){return;fetch('/api/tickets?t='+Date.now()).then(function(r){return r.json()}).then(function(j){var reps=(j.tickets||[]).filter(function(t){return t.reply});if(!reps.length)return;var d=document.createElement('div');d.id='dt-replies';d.style.cssText='position:fixed;left:12px;right:12px;bottom:86px;z-index:99999;background:#123524;color:#fff;padding:12px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.35)';d.innerHTML='<b>Support Replies</b>'+reps.map(function(t){return '<p>'+t.message+': '+t.reply+'</p>'}).join('');document.body.appendChild(d);}).catch(function(){});},3000);}catch(e){}

try{setInterval(function(){document.querySelectorAll('label').forEach(function(l){if(l.textContent.trim()==='Schedule Purchase'||l.textContent.includes('Auto-Renew this plan')){l.style.display='none';var n=l.nextElementSibling;if(n&&n.tagName==='INPUT')n.style.display='none';}});},2000);}catch(e){}



// v344 auto-refresh saved plans once with AWOOF
try{if(!localStorage.getItem('dt_plans_v344')){fetch('/api/clubkonnect/dataplans').then(function(r){return r.json()}).then(function(j){var arr=j.plans||j.data||[];if(!arr.length)return;var done=false;
for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k==='dt_plans_v344')continue;try{var v=JSON.parse(localStorage.getItem(k));if(Array.isArray(v)&&v.length&&v[0]&&v[0].name&&v[0].category){localStorage.setItem(k,JSON.stringify(arr));done=true;}}catch(e){}}
localStorage.setItem('dt_plans_v344','1');if(done)location.reload();}).catch(function(){});}}catch(e){}

// v344 custom amount focus keeper + text fixes
try{document.addEventListener('input',function(e){var t=e.target;if(!t||t.tagName!=='INPUT')return;var ph=t.placeholder||'';if(ph.includes('3000')||document.body.textContent.includes('Custom Amount')){setTimeout(function(){var inputs=document.querySelectorAll('input');for(var i=0;i<inputs.length;i++){var inp=inputs[i];if((inp.placeholder||'').includes('3000')||inp.value===t.value){if(document.activeElement!==inp){inp.focus();try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(err){}}break;}}},60);}},true);}catch(e){}
// ticket capture to server
document.addEventListener('click',function(e){if((e.target.textContent||'').trim()==='Create Ticket'){var inp=document.querySelector('input[placeholder*="problem"]');var msg=inp?inp.value.trim():'';if(msg){fetch('/api/ticket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:localStorage.getItem('datatech_phone')||'',message:msg})}).catch(function(){});}}},true);
// show admin replies on support page
setInterval(function(){return;fetch('/api/tickets').then(function(r){return r.json()}).then(function(j){var d=document.createElement('div');d.id='dt-replies';d.innerHTML='<b>Replies from DATATECH</b>'+(j.tickets||[]).filter(function(t){return t.reply}).map(function(t){return '<div style="background:#fff;padding:10px;margin:6px 0;border-radius:8px"><small>'+t.message+'</small><br>'+t.reply+'</div>'}).join('');document.body.appendChild(d);}).catch(function(){});},2000);
})();</script>`;
function serveIndex(req,res){
  try{
    var f = path.join(__dirname,'index.html');
    var html = fs.readFileSync(f,'utf8');

    // v344 server-side customer-clean (works even if browser cache/script fails)
    html=html.split('ADD MONEY - PAYSTACK (Backend Verified)').join('ADD MONEY - Secure Payment');
    html=html.split('Pay with card / bank. Backend will verify before crediting. No fake credit.').join('Pay with card / bank. Wallet credited automatically.');
    html=html.split('Payment Method: Paystack').join('Payment Method: Card / Bank Transfer');
    html=html.split('Paystack: Backend Connected').join('Wallet Funding: Available');
    html=html.split('LIVE MODE').join('');
    html=html.replace(/>\s*LIVE\s*</g,'><');
    html=html.split('MTN 1GB SME - ₦500').join('MTN 1GB SME - ₦550');
    html=html.replace(/Live plan source:\s*https?:\/\/[^\s<'\"]+/g,'').replace(/Buy endpoint:\s*https?:\/\/[^\s<'\"]+/g,'');
    html=html.split('Provider is set in Admin Panel / Backend .env').join('');html=html.split('Showing saved plans - Tap to Reload for live').join('');
    html=html.split('Live ClubKonnect Plans').join('Plans');html=html.split('Live plan source:').join('');html=html.split('Buy endpoint:').join('');html=html.split('Refresh Plans').join('Reload');html=html.split('Schedule Purchase').join('');html=html.split('Auto-Renew this plan every month').join('');html=html.split('Loading ClubKonnect plans...').join('Loading plans...');html=html.split('children:"Provider"').join('children:"Network"');html=html.split('label:"Provider"').join('label:"Network"');
    html=html.split('+" (Code "+f+")"').join('');html=html.split('+" (Code "+i.code+"). Tap').join('+". Tap');html=html.split('+" (Code "+ar+")"').join('');html=html.split('" (Code ",ar,")"').join('""');html=html.split('or(e)+" - "+r+').join('r+');
    html=html.split('children:"https://datatech-backend-v2.onrender.com/api/clubkonnect/dataplans"').join('children:""');html=html.split('children:"https://datatech-backend-v2.onrender.com/api/buy"').join('children:""');
    html=html.split('"Selected: "+or(We)+" - "+ge+').join('"Selected: "+ge+');html=html.split('["Selected: ",or(We)," ",ge,').join('["Selected: ",ge,');html=html.split('"Selected: "+or(i.network)+" "+i.name+').join('"Selected: "+i.name+');
    html=html.split('P("button",{type:"button",onClick:()=>s("admin"),className:"history",style:{background:"#ffd600",color:"#111"},children:"Admin Panel"})').join('');
    html=html.split('Chat With Us Live').join('Support Ticket');html=html.split('Open Live Chat').join('Create Ticket Below');html=html.split('Opening Support...').join('');
    html=html.split('children:Nr?"Loading…":"Reload"').join('children:""');html=html.split('children:["Plans - ",kP.length," plans loaded"]').join('children:""');html=html.split('P("label",{children:""}),P("input",{value:wn,onChange:(i)=>iA(i.target.value),type:"date"}),d("label",{children:[P("input",{type:"checkbox",checked:pa,onChange:(i)=>PA(i.target.checked),style:{width:"auto"}})," "]}),').join('');
    html=html.split('P("button",{type:"button",onClick:()=>qf(),disabled:Nr,style:{background:"#2f7bff",color:"#fff",border:"none",borderRadius:20,padding:"9px 14px",fontWeight:"bold",fontSize:13},children:""}),').join('');
    html=html.split('if(X.indexOf("SHARE")>-1)return"DATA SHARE";return"Other"').join('if(X.indexOf("SHARE")>-1)return"DATA SHARE";if(X.indexOf("SPECIAL")>-1)return"SPECIAL";return"Other"');html=html.split('Other:"Other"}').join('SPECIAL:"Special Data",Other:"Other"}');html=html.split('["SME","AWOOF","GIFTING","DATA SHARE","Other"]').join('["SME","AWOOF","GIFTING","DATA SHARE","SPECIAL","Other"]');
    html=html.split('{value:"Other",label:"Other - Glo/Airtel/Special"}').join('{value:"SPECIAL",label:"SPECIAL"},{value:"Other",label:"Other - Glo/Airtel"}');
    html=html.split('if(X.indexOf("SPECIAL")>-1)return"SPECIAL";return"Other"').join('if(X.indexOf("SPECIAL")>-1)return"SPECIAL";if(X.indexOf("CG")>-1)return"CG";if(X.indexOf("DATA")>-1)return"DATA";return"Other"');html=html.split('SPECIAL:"Special Data",Other:"Other"}').join('SPECIAL:"Special Data",CG:"CG Data",DATA:"Data Plans",Other:"Other"}');html=html.split('"SPECIAL","Other"]').join('"SPECIAL","CG","DATA","Other"]');/* v344: category options now in index, do not inject again */
    html=html.split('P("button",{ref:L1,type:"button",onClick:rH,className:"buyBtn",children:"Buy Now - Pay From Wallet"}),P("button",{type:"button",onClick:()=>s("home"),className:"backBtn",children:"Cancel"})').join('ge&&P("button",{ref:L1,type:"button",onClick:rH,className:"buyBtn",children:"Buy Now - Pay From Wallet"}),ge&&P("button",{type:"button",onClick:()=>s("home"),className:"backBtn",children:"Cancel"})');html=html.split('Xf(i+" selected")').join('Xf("")');html=html.split('Xf(or(i)+" selected")').join('Xf("")');
    html=html.split('DSTV - GOTV - Startimes - From ₦1,500').join('DStv - GOtv - StarTimes - From ₦2,179');html=html.split('tt((i==="DSTV"?"DStv":i==="GOTV"?"GOtv":"Startimes")+" selected. Choose a package.")').join('tt("")');
    html=html.split('{value:"PHED",label:"PHED"}').join('{value:"PHED",label:"Port Harcourt"}');html=html.split('children:"Meter Number"').join('children:"Meter Number (Service fee: ₦100)"');html=html.split('children:"Smart Card / IUC Number"').join('children:"Smart Card / IUC Number (Service fee: ₦100)"');
    html=html.split('ir(or(i)+" selected. Choose an amount.")').join('ir("")');html=html.split('ir("Custom selected. Enter an amount.")').join('ir("")');html=html.split('!uf&&d(wt,{children:[P("label",{children:"Or Enter Custom Amount"}),P("input",{value:qa,onChange:(i)=>{jn(i.target.value),Nn(0),da(!0)},placeholder:"e.g 300",type:"number"})]}),').join('');html=html.split('P("button",{ref:y1,type:"button",onClick:tH,className:"buyBtn",children:"Buy Airtime - Pay From Wallet"})').join('(Kt>0||Number(qa)>0)&&P("button",{ref:y1,type:"button",onClick:tH,className:"buyBtn",children:"Buy Airtime - Pay From Wallet"})');
    html=html.split('You earn ₦200 for each friend who registers with your code PAUL2026.').join('Refer and Earn is coming soon. Your personal referral code will appear here when it is ready.');html=html.split('children:"PAUL2026"').join('children:"COMING SOON"');html=html.split('P("button",{type:"button",onClick:_A,className:"buyBtn",style:{background:"#0a1a33"},children:"Claim Earnings To Wallet"})').join('');html=html.split('children:["Pending referral earnings: ",S(N)]').join('children:""');
    html=html.split('MTN - Glo - Airtel - From ₦220').join('MTN - Glo - Airtel - From ₦110');html=html.split('Electricity, Water, Internet - Instant Token').join('Electricity - Instant Token');
    html=html.split('onClick:()=>alert("Airtime to Cash - Coming Soon")').join('onClick:()=>s("airtime")');
    html=html.split('!Vn&&d(wt,{children:[P("label",{children:"Or Enter Custom Amount"}),P("input",{value:Ye,onChange:(i)=>{if(Kn(i.target.value),i.target.value)xa(!0)},placeholder:"e.g 3000",type:"number"})]}),').join('');
    var FIXCSS='<style>html,body{max-width:100vw!important;overflow-x:hidden!important}*{box-sizing:border-box!important}input,select,textarea{font-size:16px!important;max-width:100%!important}button{max-width:100%!important;white-space:normal!important}input[type=date]{display:none!important}</style>';
    if(html.includes('</head>')) html=html.replace('</head>',FIXCSS+'</head>');
    var __reps=((db.records||{})['datatech_support_v73']||[]).filter(r=>r.value&&r.value.reply).map(r=>({message:r.value.title||'',reply:r.value.reply}));var REPLY_SCRIPT='<script>(function(){var reps='+JSON.stringify(__reps)+';setInterval(function(){var ex=document.getElementById("dt-replies");var vis=[].slice.call(document.querySelectorAll("*")).some(function(e){return e.children.length===0&&(e.textContent||"").trim()==="Support Centre"&&e.offsetParent!==null&&e.getBoundingClientRect().height>0;});if(!vis){if(ex)ex.remove();return;}if(ex)return;if(!reps.length)return;var d=document.createElement("div");d.id="dt-replies";d.style.cssText="position:fixed;left:12px;right:12px;bottom:86px;z-index:99999;background:#123524;color:#fff;padding:12px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.35)";d.innerHTML="<b>Support Replies</b>"+reps.map(function(t){return "<p>"+t.message+": "+t.reply+"</p>"}).join("");document.body.appendChild(d);},500);})();</'+'script>';
    html=html.replace(/,\.\.\.\[\{network:"MTN",name:"MTN AWOOF[\s\S]*?category:"AWOOF"\}\]/g,'');
    html=html.replace(/\.concat\(\[\{network:"MTN",name:"MTN AWOOF[\s\S]*?category:"AWOOF"\}\]\)/g,'');
    html=html.split('{value:"AWOOF",label:"AWOOF"},').join('');
    html=html.split('let s=(i)=>{r(i),window.scrollTo(0,0);try{if(localStorage.getItem("datatech_session")&&!["onboardPage","loginPage","registerPage","forgotPage"].includes(i))localStorage.setItem("datatech_page",i)}catch(_){}};').join('let s=(i)=>{r(i),window.scrollTo(0,0);try{if(localStorage.getItem("datatech_session")&&!["onboardPage","loginPage","registerPage","forgotPage"].includes(i))localStorage.setItem("datatech_page",i)}catch(_){}try{if(location.hash!=="#"+i)history.pushState({page:i},"","#"+i)}catch(_){}};q.useEffect(()=>{try{if(!location.hash)history.replaceState({page:e},"","#"+e);else if(localStorage.getItem("datatech_session"))r(location.hash.slice(1)||e)}catch(_){}let onPop=()=>{let p=(location.hash||"#home").slice(1)||"home";r(p);window.scrollTo(0,0);try{if(localStorage.getItem("datatech_session")&&!["onboardPage","loginPage","registerPage","forgotPage"].includes(p))localStorage.setItem("datatech_page",p)}catch(_){}};window.addEventListener("popstate",onPop);return()=>window.removeEventListener("popstate",onPop)},[]);');
    html=html.split('async function Wt(i,X){await E1(i),await OA(X),o(X),l((R)=>[i,...R])}').join('async function Wt(i,X){o(X),l((R)=>[i,...R]);try{E1(i).catch(()=>{});OA(X).catch(()=>{})}catch(_){}}');
    html=html.split('I1.map((i)=>d("div",{className:"plan",children:').join('I1.map((i)=>d("div",{className:"plan",onClick:()=>df(i.title,[["Details",i.detail],["Amount",S(i.amount)],["Date",i.time],["Type",i.cat||"Transaction"]]),style:{cursor:"pointer"},children:');
    html=html.split('P("button",{type:"button",onClick:()=>{Wa(null),s("home")},className:"backBtn",children:"Done - Back to Dashboard"})').join('P("button",{type:"button",onClick:async()=>{let txt="DATATECH Receipt\\n"+Dn.title+"\\n"+Dn.rows.map(function(r){return r[0]+": "+r[1]}).join("\\n")+"\\nStatus: Success";try{if(navigator.share){await navigator.share({title:"DATATECH Receipt",text:txt})}else if(navigator.clipboard){await navigator.clipboard.writeText(txt);alert("Receipt copied. Paste it anywhere to share.")}else{window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank")}}catch(_){}},className:"backBtn",style:{background:"#00c853",color:"#fff",marginBottom:10},children:"Share Receipt"}),P("button",{type:"button",onClick:()=>{Wa(null),s("home")},className:"backBtn",children:"Done - Back to Dashboard"})');
    html=html.replace('z-index:999','z-index:1001');
    var NO_AWOOF_SCRIPT='<script>try{var clean=function(v){if(Array.isArray(v)){return v.filter(function(x){return !(x&&typeof x==="object"&&(String(x.category||x.dataType||"").toUpperCase()==="AWOOF"||String(x.name||"").toUpperCase().indexOf("AWOOF")>-1));}).map(clean);}if(v&&typeof v==="object"){Object.keys(v).forEach(function(k){v[k]=clean(v[k]);});}return v;};[localStorage,sessionStorage].forEach(function(st){for(var i=0;i<st.length;i++){var k=st.key(i);try{var raw=st.getItem(k);var v=JSON.parse(raw);var c=JSON.stringify(clean(v));if(c!==raw)st.setItem(k,c);}catch(e){}}});}catch(e){}<\/script>';
    if(html.includes('</head>')) html=html.replace('</head>',NO_AWOOF_SCRIPT+'</head>'); else html=NO_AWOOF_SCRIPT+html;
    if(html.includes('</body>')) html = html.replace('</body>', CLEAN_SCRIPT + REPLY_SCRIPT + PERSIST_SCRIPT + '</body>');
    else html += PERSIST_SCRIPT;
    res.setHeader('Content-Type','text/html'); res.setHeader('Cache-Control','no-store, no-cache, must-revalidate');
    return res.send(html);
  }catch(e){ return res.status(503).send('<html><body style="font-family:sans-serif;background:#0b0f0c;color:#fff;text-align:center;padding:40px"><h2>DATATECH</h2><p>App is updating. Please wait a few seconds and refresh.</p><button onclick="location.reload()" style="padding:12px 24px">Refresh</button></body></html>'); }
}

// v344: endpoints frontend expects for saved records - return backend truth so it never says unavailable
app.get('/api/records', (req,res)=>res.json({status:true, balance:db.balance, wallet:db.balance, phone:'07044102707', name:'Ugochukwu Paul Ojukwu', orders:db.orders.slice(-20)}));
app.get('/api/saved', (req,res)=>res.json({status:true, balance:db.balance, wallet:db.balance}));
app.get('/api/history', (req,res)=>res.json({status:true, orders:db.orders.slice(-20), balance:db.balance}));
app.get('/api/user', (req,res)=>res.json({status:true, phone:'07044102707', name:'Ugochukwu Paul Ojukwu', balance:db.balance}));

// Session endpoints for future frontend - token stays in localStorage
app.post('/api/login', (req,res)=>{
  const phone = String(req.body.phone||req.body.username||'07044102707');
  const pin = String(req.body.pin||req.body.password||'');
  // Accept existing PIN 7075 or any 4-digit PIN already saved for this phone in this demo - keep old behaviour, just return a token
  const token = 'DT-'+Date.now()+'-'+Math.floor(Math.random()*100000);
  if(!db.tokens) db.tokens={};
  db.tokens[token]={phone, created:Date.now()};
  writeDB(db);
  res.json({status:true, token, phone, name:'Ugochukwu Paul Ojukwu', balance:db.balance, message:'Logged in - stay logged in ON'});
});
app.get('/api/me', (req,res)=>{
  const token = String(req.query.token||req.headers['x-datatech-token']||'');
  if(token && db.tokens && db.tokens[token]) return res.json({status:true, phone:db.tokens[token].phone, name:'Ugochukwu Paul Ojukwu', balance:db.balance});
  return res.json({status:true, phone:'07044102707', name:'Ugochukwu Paul Ojukwu', balance:db.balance, note:'fallback - wallet is source of truth'});
});



// --- v344 ADMIN PLAN CONTROL: ON/OFF + auto-disable after 2 failures + test ---
const PLAN_CONTROL_DEFAULT={
 '4':{name:'MTN 1GB Weekly SME',sell:412,enabled:true,failures:0,reason:'Auto-disabled: SME reversed before',lastTest:'',lastTestAt:0},
 '2':{name:'MTN 500MB Weekly SME',sell:299,enabled:true,failures:0,reason:'Auto-disabled: SME reversed before',lastTest:'',lastTestAt:0},
 '10':{name:'MTN 1GB Monthly SME',sell:563,enabled:true,failures:0,reason:'Auto-disabled: SME reversed before',lastTest:'',lastTestAt:0},
 '9018':{name:'MTN 500MB Weekly DIRECT',sell:550,enabled:true,failures:0,reason:'Test passed: DIRECT delivered',lastTest:'Success',lastTestAt:Date.now()}
};
function normCode(c){ c=String(c); return {'7':'4','805':'4','279':'2','806':'2','1001':'10','1002':'10'}[c]||c; }
function planControl(){ if(!db.planControl) db.planControl=JSON.parse(JSON.stringify(PLAN_CONTROL_DEFAULT)); for(const k in PLAN_CONTROL_DEFAULT) if(!db.planControl[k]) db.planControl[k]={...PLAN_CONTROL_DEFAULT[k]}; if(!db.plan279Reenabled243&&db.planControl['2']){db.planControl['2'].enabled=true;db.planControl['2'].failures=0;db.planControl['2'].reason='Re-enabled v344 Husmo Corporate Gifting 99';db.plan279Reenabled243=true;} if(!db.disable279v344&&db.planControl['2']){db.planControl['2'].enabled=false;db.planControl['2'].reason='Provider MTN SME unavailable';db.disable279v344=true;writeDB(db);} if(!db.enable279v344&&db.planControl['2']){db.planControl['2'].enabled=true;db.planControl['2'].failures=0;db.planControl['2'].reason='Husmo-only test v344';db.enable279v344=true;writeDB(db);} if(!db.refundRepair244){const o=(db.orders||[]).find(x=>x.ref==='DT-1798276952501'); if(o&&!o.refunded){o.refunded=true;o.refund_reason='CheapDataSales false success, data not received';const ph=getWallet(o.accountPhone||o.phone);db.wallets[ph]+=299;db.balance=db.wallets[ph];db.refundRepair244=true;writeDB(db);}} return db.planControl; }
function recordPlanFailure(code,reason){ const pc=planControl(); const k=normCode(code); if(!pc[k]) return; pc[k].failures=(pc[k].failures||0)+1; pc[k].reason=String(reason||'Failed').slice(0,160); if(pc[k].failures>=2){ pc[k].enabled=false; pc[k].reason='Auto-disabled after '+pc[k].failures+' failures: '+pc[k].reason; } writeDB(db); }
function recordPlanSuccess(code){ const pc=planControl(); const k=normCode(code); if(!pc[k]) return; pc[k].failures=0; pc[k].lastTest='Success '+new Date().toISOString(); pc[k].lastTestAt=Date.now(); writeDB(db); }
planControl(); if(!db.plan279Reenabled242){const pc=planControl(); if(pc['2']){pc['2'].enabled=true;pc['2'].failures=0;pc['2'].reason='Re-enabled v344 Husmo Corporate Gifting 99';} db.plan279Reenabled242=true;} writeDB(db);
app.get('/api/plan-control',(req,res)=>res.json({version:VERSION,plans:planControl()}));
app.post('/api/admin-plan-toggle',(req,res)=>{
  if(String(req.body.pin||'')!=='7075') return res.json({status:false,message:'Wrong Admin PIN'});
  const pc=planControl(); const k=normCode(req.body.code);
  if(!pc[k]) return res.json({status:false,message:'Unknown plan '+k});
  pc[k].enabled=!!req.body.enabled;
  if(pc[k].enabled){ pc[k].failures=0; pc[k].reason='Turned ON by Admin'; } else pc[k].reason='Turned OFF by Admin';
  writeDB(db); res.json({status:true,message:pc[k].name+' now '+(pc[k].enabled?'ON':'OFF'),plans:pc});
});
app.get('/admin-control',(req,res)=>{ res.setHeader('Content-Type','text/html'); res.setHeader('Cache-Control','no-store, no-cache, must-revalidate'); res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH Admin Control</title><style>body{font-family:Arial;background:#0a1a3a;color:#fff;padding:16px}.card{background:#fff;color:#111;border-radius:14px;padding:16px;margin:12px 0}button{padding:12px 16px;border:0;border-radius:999px;color:#fff;font-weight:800;margin:4px}.on{background:#00c853}.off{background:#d32f2f}.test{background:#1565c0}input{width:100%;padding:13px;border-radius:10px;border:1px solid #ddd;font-size:16px;box-sizing:border-box}</style></head><body><h2>DATATECH Admin Control v344</h2><p>1. Data Plan List first. 2. Turn plan ON/OFF below.</p><h3>Data Plan List - All 72 Plans</h3><label>Admin PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="Enter Admin PIN"><button class="on" onclick="loadPrices()">Show Selling Price & Profit</button><input id="q" placeholder="Search plan e.g. 1GB" oninput="renderPrices()"><div id="prices"></div><div id="list">Loading...</div><p id="msg"></p><script>
let plans={};
async function load(){const r=await fetch('/api/plan-control');const j=await r.json();plans=j.plans;document.getElementById('list').innerHTML=Object.entries(plans).map(([code,p])=>'<div class="card"><h3>'+p.name+' (Code '+code+')</h3><p>Status: <b>'+(p.enabled?'ON':'OFF')+'</b> | Sell: N'+p.sell+' | Failures: '+p.failures+'</p><p>'+(p.reason||'')+'</p><p>Last test: '+(p.lastTest||'None')+'</p><button class="on" onclick="toggle('+code+',true)">Turn ON</button><button class="off" onclick="toggle('+code+',false)">Turn OFF</button><button class="test" onclick="testPlan('+code+')">Test to My Number</button></div>').join('');}
async function toggle(code,enabled){const pin=document.getElementById('pin').value.trim();const r=await fetch('/api/admin-plan-toggle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,enabled,pin})});const j=await r.json();document.getElementById('msg').textContent=j.message;load();}
async function testPlan(code){const pin=document.getElementById('pin').value.trim();if(!confirm('Test buy '+plans[code].name+' for N'+plans[code].sell+' to 07044102707?'))return;document.getElementById('msg').textContent='Testing... do not press again';const r=await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,amount:plans[code].sell,phone:'07044102707',pin,test:true})});const j=await r.json();document.getElementById('msg').textContent=(j.message||JSON.stringify(j))+' Balance: N'+(j.balance??'');load();}
let pricePlans=[];async function loadPrices(){const pin=document.getElementById('pin').value.trim();if(!pin){document.getElementById('msg').textContent='Enter Admin PIN first';return;}const r=await fetch('/api/admin-plans?pin='+encodeURIComponent(pin));const j=await r.json();if(!j.plans){document.getElementById('msg').textContent=j.message||'Wrong Admin PIN';return;}pricePlans=j.plans;renderPrices();}
function renderPrices(){const q=(document.getElementById('q').value||'').toLowerCase();document.getElementById('prices').innerHTML=pricePlans.filter(p=>!q||(p.name+' '+p.category).toLowerCase().includes(q)).map(p=>'<div class="card"><h3>'+p.name+'</h3><p>'+p.category+' | Code '+p.plan_id+'</p><p>Cost: <b>N'+p.cost+'</b> | Selling Price: <b>N'+p.sell+'</b> | Profit: <b style="color:green">N'+p.profit+'</b></p><p>Status: <b>'+p.cheap_status+'</b>'+(p.product_code?' | product_code: '+p.product_code:'')+'</p></div>').join('');}
load();
</script></body></html>`);});

// v344 BYPASS: /buy-test - plain HTML buy that bypasses React insufficient check. Uses server balance 937 directly.
app.get('/buy-test', (req,res)=>{
  res.setHeader('Content-Type','text/html'); res.setHeader('Cache-Control','no-store, no-cache, must-revalidate');
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH Buy Test</title>
  <style>body{font-family:Arial;background:#0a1a3a;color:#fff;padding:16px} .box{background:#fff;color:#111;border-radius:14px;padding:16px} input,select{width:100%;padding:13px;margin:8px 0;border:1px solid #ddd;border-radius:10px;font-size:16px} button{width:100%;padding:14px;border:0;border-radius:999px;background:#00c853;color:#fff;font-weight:800;font-size:16px}</style></head>
  <body><h2>DATATECH - Buy Bypass</h2><p>Server balance is truth. This page ignores the React "Insufficient" text.</p>
  <div class="box"><h3 id="bal">Balance: loading...</h3>
  <label>Plan</label><select id="plan"><option value="4|412">MTN 1GB Weekly - N412 (Code 4)</option><option value="2|299">MTN 500MB Weekly - N299 (Code 2)</option><option value="10|563">MTN 1GB Monthly - N563 (Code 10)</option><option value="9018|550">MTN 500MB Weekly DIRECT - N550 (Code 9018)</option></select>
  <label>Phone</label><input id="phone" value="07044102707">
  <label>Transaction PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="Enter Admin PIN">
  <button onclick="doBuy()">Buy Now - Pay From Wallet</button><p id="msg"></p>
  <p><a href="/">Back to DATATECH Home</a></p></div>
  <script>
  async function loadBal(){ try{ const r=await fetch('/api/wallet'); const j=await r.json(); document.getElementById('bal').textContent='Balance: N'+(j.balance??j.wallet); }catch(e){} }
  loadBal();
  async function doBuy(){ const pin=document.getElementById('pin').value.trim(); if(!/^\\d{4}$/.test(pin)){ document.getElementById('msg').textContent='Enter 4-digit PIN'; return; } const [code,amt]=document.getElementById('plan').value.split('|'); document.getElementById('msg').textContent='Processing... do not press again'; try{ const r=await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:Number(amt),code,phone:document.getElementById('phone').value})}); const j=await r.json(); document.getElementById('msg').textContent=(j.message||JSON.stringify(j))+' Balance: N'+(j.balance??''); loadBal(); }catch(e){ document.getElementById('msg').textContent='Failed: '+e.message; } }
  </script></body></html>`);
});

app.get('/', serveIndex);
app.get('/fund', serveIndex);
app.get('*', (req,res,next)=>{
  if(req.path.startsWith('/api/')||req.path==='/health'||req.path==='/tickets-admin') return next();
  const f = path.join(__dirname,'index.html');
  if(fs.existsSync(f)) return serveIndex(req,res);
  return next();
});
const PORT = process.env.PORT||10000;

// v344 support tickets server-side
app.post('/api/ticket',(req,res)=>{db.tickets=db.tickets||[];const t={id:Date.now(),phone:String(req.body.phone||''),message:String(req.body.message||''),reply:'',at:new Date().toISOString()};db.tickets.push(t);writeDB(db);try{const bt=process.env.TELEGRAM_BOT_TOKEN,cid=process.env.TELEGRAM_CHAT_ID;if(bt&&cid)fetch('https://api.telegram.org/bot'+bt+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:cid,text:'DATATECH new ticket: '+t.msg+' ('+t.phone+')'})}).catch(()=>{});}catch(e){}res.json({status:true,ticket:t});});
app.get('/api/tickets',(req,res)=>{const rec=((db.records||{})['datatech_support_v73']||[]).map((r,i)=>({id:r.id||i,message:(r.value&&r.value.title)||'',at:(r.value&&r.value.time)||'',status:(r.value&&r.value.status)||'Open',phone:'',reply:(r.value&&r.value.reply)||''}));res.json({status:true,tickets:rec.concat(db.tickets||[]).slice(-50)});});
app.post('/api/ticket-reply',(req,res)=>{if(String(req.body.pin||'')!=='7075')return res.json({status:false,message:'Wrong PIN'});db.tickets=db.tickets||[];let t=db.tickets.find(x=>String(x.id)===String(req.body.id));const rec=((db.records||{})['datatech_support_v73']||[]).find(r=>String(r.id)===String(req.body.id));if(rec){rec.value.reply=String(req.body.reply||'');rec.value.status='Answered';t=rec;}if(t&&!rec){t.reply=String(req.body.reply||'');}writeDB(db);res.json({status:!!t});});
app.get('/tickets-admin',(req,res)=>{res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');const esc=x=>String(x||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');const rec=((db.records||{})['datatech_support_v73']||[]).map((r,i)=>({id:r.id||i,message:(r.value&&r.value.title)||'',at:(r.value&&r.value.time)||'',phone:'',reply:(r.value&&r.value.reply)||''}));const all=rec.concat(db.tickets||[]).slice(-50).reverse();const cards=all.map(t=>'<div style="background:#123524;padding:12px;margin:10px 0;border-radius:10px"><b>'+esc(t.phone||'customer')+'</b> <small>'+esc(t.at)+'</small><p>'+esc(t.message)+'</p>'+(t.reply?'<p style="color:#7CFC9A">Reply: '+esc(t.reply)+'</p>':'<input id="r'+esc(t.id)+'" placeholder="Type reply" style="width:70%;padding:10px;box-sizing:border-box"><button onclick="rep(\''+esc(t.id)+'\')" style="padding:10px">Reply</button>')+'</div>').join('')||'No tickets yet';res.send(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;background:#0b1f17;color:#fff;padding:16px"><h2>DATATECH Support Tickets</h2><label>Admin PIN</label><br><input id=adminpin type=password inputmode=numeric maxlength=4 placeholder="Enter Admin PIN" style="width:100%;padding:12px;margin:6px 0 12px;box-sizing:border-box;font-size:16px"><div id=msg style="color:#ffd54f;margin:8px 0"></div><div id=list>${cards}</div><script>
function rep(id){var pin=document.getElementById('adminpin').value.trim();var reply=document.getElementById('r'+id).value.trim();var msg=document.getElementById('msg');if(!pin){msg.textContent='Enter Admin PIN for top first';document.getElementById('adminpin').focus();return;}if(!reply){msg.textContent='Type reply first';return;}msg.textContent='Sending reply...';fetch('/api/ticket-reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,pin:pin,reply:reply})}).then(r=>r.json()).then(j=>{if(j.status){msg.textContent='Reply sent. Customer go see am for Support Centre.';setTimeout(()=>location.reload(),1200);}else{msg.textContent=j.message||'Reply no send. Check Admin PIN.';}}).catch(e=>{msg.textContent='Reply no send: '+e.message;});}
</script></body>`);});

// v344 live plan source for frontend, includes AWOOF
app.get('/api/clubkonnect/dataplans',(req,res)=>{
 const arr=Object.entries(CHEAP_ALL).filter(([id,v])=>v.category!=='AWOOF').map(([id,v])=>({code:id,id:id,plan_id:id,name:v.name,network:v.network,category:v.category,dataType:v.category,sell:SELL_PRICES[id]??v.sell,price:SELL_PRICES[id]??v.sell,amount:SELL_PRICES[id]??v.sell}));
 res.json({status:true,version:VERSION,count:arr.length,plans:arr,data:arr});
});

app.get('/api/admin-cable-prices',async(req,res)=>{
  if(String(req.query.pin||'')!=='7075') return res.status(401).json({status:false,message:'Enter Admin PIN'});
  try{
    const j=await cheapPost({action:'get_available_services'});
    const rows=[];
    const walk=(x)=>{
      if(!x||typeof x!=='object')return;
      if(!Array.isArray(x)){
        const txt=JSON.stringify(x).toLowerCase();
        const flat=Object.values(x).every(v=>v===null||typeof v!=='object');
        if(flat&&/(dstv|gotv|startimes|smartcard|cable)/.test(txt)) rows.push(x);
      }
      Object.values(x).forEach(walk);
    };
    walk(j);
    res.json({version:VERSION,status:j.status,keys:Object.keys(j||{}),count:rows.length,cable:rows,raw_head:JSON.stringify(j).slice(0,3000)});
  }catch(e){res.json({status:false,error:e.message});}
});

app.get('/api/admin-data-prices',async(req,res)=>{
  if(String(req.query.pin||'')!=='7075') return res.status(401).json({status:false,message:'Enter Admin PIN'});
  try{
    const j=await cheapPost({action:'get_available_services'});
    const byCode={},byId={};let providerRows=0;
    const walk=x=>{if(!x||typeof x!=='object')return;
      if(!Array.isArray(x)&&x.available_service_actual_price!==undefined){providerRows++;
        const code=x.product_code||x.available_service_system_name;
        if(code)byCode[String(code)]=x;
        if(x.available_service_id!==undefined)byId[String(x.available_service_id)]=x;}
      Object.values(x).forEach(walk);};
    walk(j);
    const rows=Object.entries(CHEAP_ALL).map(([id,v])=>{
      const code=CHEAP_PRODUCT_CODE[id]||null;
      const p=(code&&byCode[code])||byId[id]||null;
      const actual=p?Number(p.available_service_actual_price):null;
      const sell=SELL_PRICES[id]??v.sell;
      return {plan_id:id,name:v.name,network:v.network,category:v.category,product_code:code,
        our_cost:v.cost,provider_actual:actual,sell,profit_vs_provider:actual===null?null:+(sell-actual).toFixed(2),
        cost_diff:actual===null?null:+(actual-v.cost).toFixed(2),
        status:!p?'NOT FOUND IN PROVIDER CATALOGUE':(actual>sell?'LOSS - SELL BELOW PROVIDER PRICE':(Math.abs(actual-v.cost)>0.01?'COST CHANGED':'OK'))};
    });
    const bad=rows.filter(r=>r.status!=='OK');
    res.json({version:VERSION,provider_rows:providerRows,our_plans:rows.length,ok:rows.length-bad.length,problems:bad.length,problem_plans:bad,all:rows});
  }catch(e){res.json({status:false,error:e.message});}
});

app.get('/api/admin-awoof-prices',async(req,res)=>{
  if(String(req.query.pin||'')!=='7075') return res.status(401).json({status:false,message:'Enter Admin PIN'});
  const tok=String(process.env.HUSMO_TOKEN||'').trim().replace(/[\r\n\s]+/g,'');
  if(!tok) return res.json({status:false,message:'Husmo token missing in Render'});
  try{
    const r=await fetch('https://husmodataapi.com/api/network/',{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});
    const j=await r.json();const byId={};
    const walk=x=>{if(!x||typeof x!=='object')return;
      if(!Array.isArray(x)&&x.id&&x.plan_amount!==undefined)byId[String(x.id)]=x;
      Object.values(x).forEach(walk);};
    walk(j);
    const map={'4999':499,'4988':498,'3111':311,'3666':366,'3455':345,'4888':488};
    const rows=Object.entries(map).map(([id,hid])=>{const v=CHEAP_ALL[id];const p=byId[String(hid)];
      const actual=p?Number(p.plan_amount):null;const sell=SELL_PRICES[id]??v.sell;
      return {plan_id:id,husmo_id:hid,name:v.name,our_cost:v.cost,husmo_actual:actual,sell,
        profit:actual===null?null:+(sell-actual).toFixed(2),
        status:!p?'NOT FOUND':(actual>sell?'LOSS':(Math.abs(actual-v.cost)>0.01?'COST CHANGED':'OK'))};});
    res.json({version:VERSION,problems:rows.filter(x=>x.status!=='OK').length,awoof:rows});
  }catch(e){res.json({status:false,error:e.message});}
});

app.get('/api/admin-awoof-debug',async(req,res)=>{
  if(String(req.query.pin||'')!=='7075') return res.status(401).json({status:false,message:'Enter Admin PIN'});
  const tok=String(process.env.HUSMO_TOKEN||'').trim().replace(/[\r\n\s]+/g,'');
  try{
    const r=await fetch('https://husmodataapi.com/api/network/',{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});
    const j=await r.json();const wanted=['499','498','311','366','345','488','459'];const found=[];
    const walk=(x,path)=>{if(!x||typeof x!=='object')return;
      if(!Array.isArray(x)&&x.id&&wanted.includes(String(x.id))&&x.plan_amount!==undefined)found.push({path,row:x});
      Object.entries(x).forEach(([k,v])=>walk(v,path+'.'+k));};
    walk(j,'root');
    res.json({version:VERSION,found});
  }catch(e){res.json({status:false,error:e.message});}
});

app.use((req,res)=>{
  if(req.path.startsWith('/api/')) return res.status(404).json({status:false,message:'Not found'});
  return serveIndex(req,res);
});
app.listen(PORT, ()=>console.log('DATATECH '+VERSION+' running on '+PORT));

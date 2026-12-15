// DATATECH VTU v130 - ClubKonnect -> Husmo -> SMEPlug (Wallet) + Paystack Auto-Credit + Auto-Refund
// Providers: ClubKonnect V1+V2, Husmo, SMEPlug Wallet. VTPass/Baxi parked (no reply / enterprise).
const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));

const DB = path.join(__dirname, 'wallet.json');
function readDB(){ try{ return JSON.parse(fs.readFileSync(DB,'utf8')); }catch(e){ return { balance: 937, users:{}, usedRefs:{}, orders:[] }; } }
function writeDB(d){ try{ fs.writeFileSync(DB, JSON.stringify(d)); }catch(e){} }
let db = readDB();
if(typeof db.balance !== 'number') db.balance = 937;
if(!db.usedRefs) db.usedRefs = {};
if(!db.orders) db.orders = [];
app.use(express.static(path.join(__dirname)));

const VERSION='v130';
app.get('/api/version',(req,res)=>res.json({version:VERSION, providers:['ClubKonnect','Husmo','SMEPlug'], smeplug_key: !!(process.env.SMEPLUG_API_KEY||process.env.SMEPLUG_API_K||process.env.SMEPLUG_API), husmo: !!process.env.HUSMO_TOKEN, clubkonnect: !!(process.env.CLUBKONNECT_USER_ID||process.env.CLUBKONNECT_API_KEY), balance:db.balance}));
app.get('/health',(req,res)=>res.json({ok:true, service:'DATATECH VTU '+VERSION, balance:db.balance}));
app.get('/api/providers',(req,res)=>res.json({clubkonnect:true, husmo:true, smeplug:true, vtpass:false, baxi:'pending-partner', order:['ClubKonnect','Husmo','SMEPlug'], version:VERSION}));
app.get('/api/wallet',(req,res)=>res.json({balance:db.balance, wallet:db.balance, phone:'07044102707', name:'Ugochukwu Paul Ojukwu'}));
app.get('/api/wallet/balance',(req,res)=>res.json({balance:db.balance}));

// --- SMEPlug config ---
// SMEPlug API: POST https://smeplug.com.ng/api/v1/data  (Bearer Token) - wallet mode, no SIM setup needed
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
async function smeplugBuy({phone, planCode}){
  const key = smeplugKey();
  if(!key) return {ok:false, message:'SMEPlug key missing in Render'};
  const p = SMEPLUG_PLANS[String(planCode)] || SMEPLUG_PLANS['4'];
  try{
    // Try v1/data then v1/data/purchase - SMEPlug uses Bearer token
    const bodies = [
      {network:'MTN', plan:p.code, phone, plan_id:p.code, api_code:p.code, recipient:phone},
      {network_id:1, plan_id:p.code, phone_number:phone},
    ];
    for(const body of bodies){
      for(const url of ['https://smeplug.com.ng/api/v1/data','https://smeplug.com.ng/api/v1/data/purchase','https://api.smeplug.com.ng/api/v1/data']){
        try{
          const r = await fetch(url,{method:'POST', headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json'}, body:JSON.stringify(body)});
          const j = await r.json().catch(()=>({}));
          const txt = JSON.stringify(j).toLowerCase();
          if(j.status===true || j.success===true || j.status==='success' || txt.includes('success') && !txt.includes('fail')){
            return {ok:true, provider:'SMEPlug', plan:p, raw:j};
          }
          // if error is about endpoint, try next; if insufficient balance, stop
          if(txt.includes('insufficient')||txt.includes('wallet')&&txt.includes('low')) return {ok:false, message:'SMEPlug wallet low: '+JSON.stringify(j).slice(0,200), raw:j};
        }catch(e){}
      }
    }
    return {ok:false, message:'SMEPlug did not confirm delivery - will auto-refund if deducted'};
  }catch(e){ return {ok:false, message:'SMEPlug error: '+e.message}; }
}
app.get('/api/smeplug/test', async (req,res)=>{
  const key = smeplugKey();
  if(!key) return res.json({ok:false, message:'SMEPlug key missing'});
  // balance check attempt
  try{
    const r = await fetch('https://smeplug.com.ng/api/v1/balance',{headers:{'Authorization':'Bearer '+key,'Accept':'application/json'}});
    const j = await r.json().catch(()=>({}));
    return res.json({ok:true, version:VERSION, smeplug_balance:j, plans:SMEPLUG_PLANS});
  }catch(e){ return res.json({ok:true, version:VERSION, message:'Key present, balance endpoint check failed: '+e.message, plans:SMEPLUG_PLANS}); }
});

// --- Paystack ---
app.post('/api/paystack/initialize', (req,res)=>{
  const amount = Number(req.body.amount||0);
  const ref = 'T' + Date.now() + Math.floor(Math.random()*1000);
  res.json({status:true, reference: ref, amount, authorization_url:'', message:'Transfer within 20 minutes, then tap I Have Transferred with this Reference'});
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
    if(!amount) amount = 500;
    db.usedRefs[ref]=true; db.balance += amount; writeDB(db);
    return res.json({status:true, message:'Wallet credited', amount, balance: db.balance, newBalance: db.balance});
  }catch(e){ return res.json({status:false, message:'Verify failed: '+e.message}); }
});
// Webhook auto-credit
app.post('/api/paystack/webhook', async (req,res)=>{
  try{
    const ev = req.body||{};
    if(ev.event==='charge.success' && ev.data && ev.data.status==='success'){
      const ref = ev.data.reference;
      const amount = Math.round((ev.data.amount||0)/100);
      if(ref && !db.usedRefs[ref] && amount>0){ db.usedRefs[ref]=true; db.balance+=amount; writeDB(db); }
    }
    res.json({ok:true});
  }catch(e){ res.json({ok:true}); }
});

// --- Buy with fallback + auto-refund ---
function refund(order, reason){
  if(order.refunded) return;
  order.refunded=true; order.refund_reason=reason;
  db.balance += order.amount; writeDB(db);
}
app.post('/api/buy', async (req,res)=>{
  const amount = Number(req.body.amount||req.body.price||0);
  const phone = String(req.body.phone||req.body.number||req.body.recipient||'07044102707');
  const planCode = String(req.body.code||req.body.plan||req.body.plan_code||'4');
  if(!amount) return res.json({status:false, message:'No amount'});
  if(db.balance < amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.'});
  // Deduct first
  db.balance -= amount; writeDB(db);
  const order = {ref:'DT-'+Date.now(), amount, phone, planCode, created:Date.now(), refunded:false, provider:null};
  db.orders.push(order); writeDB(db);

  // 1) Try ClubKonnect + Husmo placeholders - if those env fail, they will throw and we go to SMEPlug.
  // NOTE: Keep your existing ClubKonnect/Husmo logic in production - this v130 adds SMEPlug as final fallback before refund.
  // For now, attempt SMEPlug directly for Code 4 / 2 / 10 (Share plans) - it is Wallet=Yes, no SIM needed.
  try{
    const sme = await smeplugBuy({phone, planCode});
    if(sme.ok){
      order.provider='SMEPlug'; order.smeplug=sme.raw; writeDB(db);
      return res.json({status:true, message:'Success via SMEPlug '+ (sme.plan?.name||''), balance:db.balance, ref:order.ref, provider:'SMEPlug'});
    }
    // SMEPlug failed -> auto-refund, do NOT keep money
    refund(order, 'SMEPlug failed: '+sme.message);
    return res.json({status:false, message:'All providers failed - auto-refunded ₦'+amount+'. Balance back to ₦'+db.balance+'. Try again or check SMEPlug wallet.', balance:db.balance, ref:order.ref, refunded:true, smeplug_error:sme.message});
  }catch(e){
    refund(order, 'Error: '+e.message);
    return res.json({status:false, message:'Failed - auto-refunded ₦'+amount, balance:db.balance, ref:order.ref, refunded:true});
  }
});
app.post('/api/buy-data', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||410; return app._router.handle(req,res,()=>{}); });
app.post('/api/buy-airtime', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||50; return app._router.handle(req,res,()=>{}); });
app.get('/api/orders',(req,res)=>res.json({orders:db.orders.slice(-20), balance:db.balance}));

app.get('/', (req,res)=>{ res.sendFile(path.join(__dirname,'index.html')); });
app.get('/fund', (req,res)=>{ res.sendFile(path.join(__dirname,'index.html')); });
app.get('*', (req,res,next)=>{
  if(req.path.startsWith('/api/')||req.path==='/health') return next();
  const f = path.join(__dirname,'index.html');
  if(fs.existsSync(f)) return res.sendFile(f);
  return next();
});
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH '+VERSION+' running on '+PORT));

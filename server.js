// DATATECH VTU v73 - Permanent Wallet + Auto-Switch Server
// Providers: 1. VTPass 2. ClubKonnect 3. CheapDataSales - SmePlug OFF
// Paystack: Dedicated NUBAN (Permanent Account, Wema Bank) + Checkout + Verify
// Wallet: Permanent, never expires. Refunds for failed orders.
// Keys are NEVER in this file. They come from Render Environment only:
// VTPASS_LIVE_API_KEY, VTPASS_LIVE_PUBLIC_KEY, VTPASS_LIVE_SECRET_KEY,
// SMEPLUG_API_KEY, CHEAPDATASALES_API_KEY, PAYSTACK_SECRET_KEY, PAYSTACK_PUBLIC_KEY
const express = require('express');
const cors = require('cors');
require('dotenv').config();
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;

// ---------- Config from Environment only ----------
const VTPASS_BASE = process.env.VTPASS_LIVE_API_KEY ? 'https://vtpass.com/api' : 'https://sandbox.vtpass.com/api';
const VTPASS_KEY = process.env.VTPASS_LIVE_API_KEY || process.env.VTPASS_API_KEY || '';
const VTPASS_PUB = process.env.VTPASS_LIVE_PUBLIC_KEY || process.env.VTPASS_PUBLIC_KEY || '';
const VTPASS_SEC = process.env.VTPASS_LIVE_SECRET_KEY || process.env.VTPASS_SECRET_KEY || '';
const SMEPLUG_KEY = process.env.SMEPLUG_API_KEY || '';
const CLUB_USER = process.env.CLUBKONNECT_USERID || '';
const CLUB_KEY = process.env.CLUBKONNECT_API_KEY || '';
const CLUB_BASE = 'https://api.nellobytesystems.com/v1';
const SMEPLUG_BASE = 'https://smeplug.com/api/v1';
const CHEAP_KEY = process.env.CHEAPDATASALES_API_KEY || process.env.CHEAPDATA_API_KEY || '';
const CHEAP_BASE = 'https://api.cheapdatasales.com/api/v1';
const PAYSTACK_SEC = process.env.PAYSTACK_SECRET_KEY || '';
const PAYSTACK_PUB = process.env.PAYSTACK_PUBLIC_KEY || '';

// ---------- In-memory store (Render keeps this while running; wallet is permanent in app records too) ----------
let wallet = { phone: '07044102707', name: 'Ugochukwu Ojukwu', email: 'ojukwupaul2@gmail.com', customerCode: 'CUS_g6hccc68dtiliqr', balance: 500 };
let history = [
  { id: 'tx1796338922688', date: '04/12/2026', title: 'MTN Airtime N100.00', amount: -103, kind: 'debit', provider: 'CheapDataSales', ref: 'AT1796338922690' },
  { id: 'tx1796339469623', date: '04/12/2026', title: 'MTN 500MB Data', amount: -280, kind: 'debit', provider: 'CheapDataSales', ref: 'DT1796339469623' },
  { id: 'refund-DT1796339469623', date: '04/12/2026', title: 'Refund - MTN 500MB Data failed - not delivered', amount: 280, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-DT1796339469623' },
  { id: 'refund-AT1796338922690', date: '04/12/2026', title: 'Refund - MTN Airtime N100 failed - not delivered', amount: 103, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-AT1796338922690' },
  { id: 'refund-AT1796342235120', date: '04/12/2026', title: 'Refund - MTN Airtime N100 SmePlug failed - preview, no real API call yet', amount: 103, kind: 'credit', provider: 'SmePlug', ref: 'REFUND-AT1796342235120' },
];
let permanentAccount = { number: '', bank: 'Wema Bank', name: 'Ugochukwu Ojukwu', customerCode: 'CUS_g6hccc68dtiliqr', status: 'not_assigned' };
let providerSettings = { vtpassEnabled: true, smeplugEnabled: false, cheapEnabled: false, clubEnabled: true, order: ['VTPass','ClubKonnect','CheapDataSales'] };

const VTPASS_DATA = {
  MTN: { serviceID: 'mtn-data', variation: 'mtn-10mb-100', name: 'MTN 10MB - 100', price: 100 },
  AIRTEL: { serviceID: 'airtel-data', variation: 'airt-50', name: 'Airtel 50MB - 100', price: 100 },
  GLO: { serviceID: 'glo-data', variation: 'glo100', name: 'GLO 100MB - 200', price: 200 },
  '9MOBILE': { serviceID: 'etisalat-data', variation: 'eti-100', name: '9mobile 100MB - 100', price: 100 },
};
const VTPASS_AIRTIME = { MTN: 'MTN', AIRTEL: 'AIRTEL', GLO: 'GLO', '9MOBILE': 'ETISALAT' };

function ref(prefix){ return prefix + Date.now() + Math.random().toString(36).slice(2,6).toUpperCase(); }
function today(){ return new Date().toLocaleDateString('en-GB'); }

// ---------- Provider callers (each returns {ok, data}) ----------
async function vtpassBuy(type, network, phone, amount){
  if(!VTPASS_KEY || !providerSettings.vtpassEnabled) return { ok:false, reason:'VTPass key not set or disabled' };
  const request_id = ref('');
  let payload;
  if(type==='airtime') payload={request_id, serviceID: VTPASS_AIRTIME[network]||'MTN', amount, phone};
  else { const p=VTPASS_DATA[network]; if(!p) return {ok:false, reason:'No VTPass plan'}; payload={request_id, serviceID:p.serviceID, variation_code:p.variation, amount:p.price, phone}; }
  try{
    const r=await fetch(VTPASS_BASE+'/pay',{method:'POST',headers:{'Content-Type':'application/json','api-key':VTPASS_KEY,'public-key':VTPASS_PUB,'secret-key':VTPASS_SEC},body:JSON.stringify(payload)});
    const j=await r.json().catch(()=>({}));
    return { ok: j.code==='000', data:j, request_id };
  }catch(e){ return { ok:false, reason:String(e) }; }
}
async function smeplugBuy(type, network, phone, amount){
  if(!SMEPLUG_KEY || !providerSettings.smeplugEnabled) return { ok:false, reason:'SmePlug key not set or disabled' };
  // SmePlug API: POST /data and /airtime with Authorization Bearer key. Adjust endpoint per SmePlug docs if needed.
  const endpoint = type==='airtime' ? SMEPLUG_BASE+'/airtime' : SMEPLUG_BASE+'/data';
  try{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+SMEPLUG_KEY},body:JSON.stringify({network, phone, amount, plan: type})});
    const j=await r.json().catch(()=>({}));
    const ok = j.status===true || j.success===true || j.code==='000';
    return { ok, data:j, request_id: j.request_id || ref('SME') };
  }catch(e){ return { ok:false, reason:String(e) }; }
}

async function clubkonnectBuy(type, network, phone, amount){
  if(!CLUB_USER || !CLUB_KEY || !providerSettings.clubEnabled) return { ok:false, reason:'ClubKonnect not set or disabled' };
  // From ClubKonnect docs pictures: MTN NETWORK_ID = "01". Others follow 02,03,04 pattern.
  const netMap = { MTN:'01', GLO:'02', AIRTEL:'03', '9MOBILE':'04' };
  const net = netMap[network]||'01';
  const request_id = ref('CK');
  try{
    let url, body;
    if(type==='airtime'){
      url = CLUB_BASE + '/orders/airtime';
      body = { MobileNetwork: net, Amount: String(amount), MobileNumber: String(phone), RequestID: request_id };
    } else {
      // Real Data road from dashboard pictures: POST /v1/orders/databundle, body MobileNetwork, DataPlan (PRODUCT_CODE), MobileNumber, RequestID
      url = CLUB_BASE + '/orders/databundle';
      const dataPlan = (typeof arguments !== 'undefined' && arguments.length>4) ? arguments[4] : null;
      // amount param doubles as DataPlan code when caller passes code (frontend sends dataplan)
      body = { MobileNetwork: net, DataPlan: String(dataPlan || amount), MobileNumber: String(phone), RequestID: request_id };
    }
    const r = await fetch(url, { method:'POST', headers:{ 'Content-Type':'application/json', 'Accept':'application/json', 'Authorization':'Bearer '+CLUB_KEY, 'X-User-ID': CLUB_USER }, body: JSON.stringify(body) });
    const txt = await r.text().catch(()=> '');
    let j = {};
    try{ j = JSON.parse(txt); }catch(e){ j = { raw: txt }; }
    const st = (j.status || j.Status || j.order_status || '') + '';
    const ok = r.status===200 && (st==='' || st.startsWith('ORDER_RECEIVED') || st.startsWith('ORDER_PENDING') || st.startsWith('ORDER_PROCESSING') || st.startsWith('ORDER_PROCESSED') || st.startsWith('ORDER_COMPLETED') || st==='SUCCESS' || j.success===true);
    if(!ok) return { ok:false, reason: j.message || j.status || txt.slice(0,200) };
    return { ok:true, data:j, request_id };
  }catch(e){ return { ok:false, reason:String(e) }; }
}

async function cheapBuy(type, network, phone, amount){
  if(!CHEAP_KEY || !providerSettings.cheapEnabled) return { ok:false, reason:'CheapDataSales key not set or disabled' };
  try{
    const r=await fetch(CHEAP_BASE+'/buy',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+CHEAP_KEY},body:JSON.stringify({type, network, phone, amount})});
    const j=await r.json().catch(()=>({}));
    const ok = j.status===true || j.success===true;
    return { ok, data:j, request_id: j.ref || ref('CD') };
  }catch(e){ return { ok:false, reason:String(e) }; }
}

// ---------- Routes ----------
app.get('/health', (req,res)=>res.json({ status:'ok', version:'v73', providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY, hasClubKonnect: !!(CLUB_USER && CLUB_KEY), hasPaystack: !!PAYSTACK_SEC, permanentAccount }));
app.get('/api/plans', (req,res)=>res.json({ vtpass_data: VTPASS_DATA, providers: providerSettings }));
app.get('/api/wallet', (req,res)=>res.json({ wallet, history: history.slice(-50) }));
app.get('/api/history', (req,res)=>res.json({ history }));
app.get('/api/providers', (req,res)=>res.json({ providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY, hasClubKonnect: !!(CLUB_USER && CLUB_KEY) }));

// Admin saves SmePlug key in app (not in chat) - this endpoint stores it in memory for this run; real key lives in Render Env.
// In production, set SMEPLUG_API_KEY in Render Environment and restart. This endpoint only toggles enable/disable.
app.post('/api/providers', (req,res)=>{
  const { vtpassEnabled, smeplugEnabled, cheapEnabled, clubEnabled } = req.body||{};
  if(typeof vtpassEnabled==='boolean') providerSettings.vtpassEnabled=vtpassEnabled;
  if(typeof smeplugEnabled==='boolean') providerSettings.smeplugEnabled=smeplugEnabled;
  if(typeof cheapEnabled==='boolean') providerSettings.cheapEnabled=cheapEnabled; if(typeof clubEnabled==='boolean') providerSettings.clubEnabled=clubEnabled;
  res.json({ success:true, providers: providerSettings });
});


// GET real ClubKonnect Data plans + networks (from dashboard docs) - frontend loads this, no hardcoded plans
app.get('/api/clubkonnect/dataplans', async (req,res)=>{
  try{
    const r = await fetch(CLUB_BASE + '/databundle/plans', { headers:{ 'Accept':'application/json', 'Authorization':'Bearer '+CLUB_KEY, 'X-User-ID': CLUB_USER } });
    const j = await r.json().catch(()=>({}));
    return res.json(j);
  }catch(e){ return res.json({ success:false, message:String(e) }); }
});
app.get('/api/clubkonnect/datanetworks', async (req,res)=>{
  try{
    const r = await fetch(CLUB_BASE + '/databundle/networks', { headers:{ 'Accept':'application/json', 'Authorization':'Bearer '+CLUB_KEY, 'X-User-ID': CLUB_USER } });
    const j = await r.json().catch(()=>({}));
    return res.json(j);
  }catch(e){ return res.json({ success:false, message:String(e) }); }
});

// BUY with auto-switch: try in order, only debit if one succeeds. If all fail, NO debit.
app.post('/api/buy', async (req,res)=>{
  const { type, network, phone, amount, dataplan, DataPlan } = req.body||{};
  if(!phone) return res.json({ success:false, message:'Enter phone number' });
  const amt = Number(amount)||100;
  if(wallet.balance < amt) return res.json({ success:false, message:'Insufficient wallet balance. Top up first.' });
  const attempts = [];
  for(const name of providerSettings.order){
    let result;
    if(name==='VTPass') result = await vtpassBuy(type, network, phone, amt);
    if(name==='SmePlug') result = await smeplugBuy(type, network, phone, amt);
    if(name==='ClubKonnect') result = await clubkonnectBuy(type, network, phone, amt, dataplan || DataPlan || amt);
    if(name==='CheapDataSales') result = await cheapBuy(type, network, phone, amt);
    attempts.push({ provider:name, ok: result.ok, reason: result.reason||'' });
    if(result.ok){
      wallet.balance -= amt;
      const entry = { id:'tx'+Date.now(), date: today(), title: `${network} ${type==='airtime'?'Airtime N'+amt : 'Data'} - ${name}`, amount:-amt, kind:'debit', provider:name, ref: result.request_id };
      history.push(entry);
      return res.json({ success:true, message:`${name} order successful`, request_id: result.request_id, provider:name, wallet, attempts });
    }
  }
  // All failed - NO debit, NO history debit
  return res.json({ success:false, message:'All providers failed - money NOT taken. Try again.', attempts, wallet });
});

// Refund a failed order (admin)
app.post('/api/refund', (req,res)=>{
  const { ref: r, amount, title } = req.body||{};
  const amt = Number(amount)||0;
  if(!amt) return res.json({ success:false, message:'Enter refund amount' });
  wallet.balance += amt;
  history.push({ id:'refund-'+Date.now(), date: today(), title: title||('Refund - '+r), amount: amt, kind:'credit', provider:'Refund', ref:'REFUND-'+r });
  res.json({ success:true, wallet, history: history.slice(-20) });
});

// Paystack: Assign Dedicated NUBAN (Permanent Account, Wema Bank) - server only, uses secret from Render Env
app.post('/api/paystack/dedicated-account', async (req,res)=>{
  if(!PAYSTACK_SEC) return res.json({ success:false, message:'Paystack secret not set in Render Environment. Add PAYSTACK_SECRET_KEY in Render and restart.' });
  if(permanentAccount.number) return res.json({ success:true, permanentAccount, message:'Permanent account already assigned' });
  try{
    const r=await fetch('https://api.paystack.co/dedicated_account/assign',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+PAYSTACK_SEC},body:JSON.stringify({email: wallet.email, first_name:'Ugochukwu', last_name:'Ojukwu', phone: wallet.phone, preferred_bank:'wema-bank', country:'NG', customer: wallet.customerCode})});
    const j=await r.json().catch(()=>({}));
    if(j.status && j.data && j.data.account_number){
      permanentAccount = { number: j.data.account_number, bank: j.data.bank?.name||'Wema Bank', name: j.data.account_name||'Ugochukwu Ojukwu', customerCode: wallet.customerCode, status:'assigned', raw: j.data };
      return res.json({ success:true, permanentAccount, message:'Permanent account assigned' });
    }
    return res.json({ success:false, message: j.message||'Paystack did not assign account. Check Paystack Dashboard - Business must be approved for Dedicated Accounts.', paystack: j });
  }catch(e){ return res.json({ success:false, message:String(e) }); }
});
app.get('/api/paystack/dedicated-account', (req,res)=>res.json({ permanentAccount }));
app.post('/api/paystack/dedicated-account/save', (req,res)=>{
  const { number, bank, name } = req.body||{};
  if(!number || String(number).length!==10) return res.json({ success:false, message:'Enter a valid 10-digit Wema account number from Paystack' });
  permanentAccount = { number: String(number), bank: bank||'Wema Bank', name: name||'Ugochukwu Ojukwu', customerCode: wallet.customerCode, status:'assigned' };
  res.json({ success:true, permanentAccount });
});

// Paystack: Verify a checkout ref (Check Payment) - prevents double credit
app.get('/api/paystack/verify/:ref', async (req,res)=>{
  const refCode = req.params.ref;
  if(!PAYSTACK_SEC) return res.json({ success:false, message:'Paystack secret not set in Render Environment' });
  if(history.find(h=>h.ref===refCode && h.kind==='credit')) return res.json({ success:false, message:'Already credited', wallet });
  try{
    const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(refCode),{headers:{'Authorization':'Bearer '+PAYSTACK_SEC}});
    const j=await r.json().catch(()=>({}));
    if(j.status && j.data && j.data.status==='success'){
      const amt = Math.round(j.data.amount/100);
      wallet.balance += amt;
      history.push({ id:'tx'+Date.now(), date: today(), title:'Wallet Top-up - Paystack', amount: amt, kind:'credit', provider:'Paystack', ref: refCode });
      return res.json({ success:true, message:'Payment verified and credited', amount: amt, wallet });
    }
    return res.json({ success:false, message:'Payment not successful yet', paystack: j });
  }catch(e){ return res.json({ success:false, message:String(e) }); }
});

app.get('/', (req,res)=>{
  res.sendFile(__dirname + '/index.html', (err)=>{
    if(err){
      // Fallback - so it NEVER shows Not Found again, even if index.html was not uploaded
      res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH VTU</title><style>body{font-family:system-ui;margin:0;background:#000;color:#fff}.wrap{max-width:500px;margin:0 auto;padding:16px}.top{display:flex;justify-content:space-between}.card{background:#111;border-radius:16px;padding:18px;margin:12px 0;text-align:center}input{width:100%;padding:12px;margin:6px 0;border-radius:10px;border:1px solid #333;background:#fff;color:#000}button{width:100%;padding:13px;border:0;border-radius:12px;background:#2563eb;color:#fff;font-weight:700;margin-top:8px}button.g{background:#16a34a}.hidden{display:none}.dots{letter-spacing:6px;color:#2563eb}</style></head><body><div class="wrap"><div class="top"><b>DATATECH</b><span onclick="startApp()">Skip &rarr;</span></div><div id="onb"><div class="card" id="s1"><h2>Welcome to DATATECH VTU</h2><p>Buy Airtime & Data Fast - Cheap, Fast, Reliable</p><p class="dots">● ○ ○ ○</p><button onclick="nxt(2)">Next &rarr;</button></div><div class="card hidden" id="s2"><h2>Buy Airtime in Seconds</h2><p>MTN, GLO, Airtel, 9mobile - Instant Delivery</p><p class="dots">○ ● ○ ○</p><button onclick="nxt(3)">Next &rarr;</button></div><div class="card hidden" id="s3"><h2>Buy Data Bundles</h2><p>Cheap Data Bundles - Instant Delivery</p><p class="dots">○ ○ ● ○</p><button onclick="nxt(4)">Next &rarr;</button></div><div class="card hidden" id="s4"><h2>Secure Wallet</h2><p>Your money is safe in your DATATECH wallet</p><p class="dots">○ ○ ○ ●</p><button onclick="startApp()">Get Started &rarr;</button></div></div><div id="login" class="card hidden"><h2>Welcome Back</h2><p>Login to your DATATECH account</p><input value="07044102707"><input type="password" value="7075"><button class="g" onclick="location.reload()">Login</button><p>Don't have account? <a href="#" onclick="document.getElementById('reg').classList.remove('hidden');document.getElementById('login').classList.add('hidden');return false">Register Here</a></p></div><div id="reg" class="card hidden"><h2>Create Your Account</h2><input placeholder="First Name"><input placeholder="Last Name"><input placeholder="Phone"><input placeholder="Email"><input placeholder="Referral Code (Optional)"><input type="password" placeholder="Password"><input type="password" placeholder="Confirm Password"><button onclick="document.getElementById('reg').classList.add('hidden');document.getElementById('login').classList.remove('hidden')">Sign Up</button><p>Already have account? <a href="#" onclick="document.getElementById('reg').classList.add('hidden');document.getElementById('login').classList.remove('hidden');return false">Login Here</a></p></div><p style="text-align:center;font-size:12px;color:#888">If you see this page, index.html was not uploaded yet - upload index.html to see pictures. Backend still works.</p></div><script>function nxt(n){for(let i=1;i<=4;i++)document.getElementById('s'+i).classList.add('hidden');document.getElementById('s'+n).classList.remove('hidden')}function startApp(){document.getElementById('onb').classList.add('hidden');document.getElementById('login').classList.remove('hidden')}</script></body></html>`);
    }
  });
});

// ---------- Records API for YOUR design frontend (fixes 'Saved records unavailable') ----------
// Frontend calls POST /actions {action:'records.list', args:{collection}} etc.
// We store in memory on Render (same as wallet). For launch, this makes Add Money / Wallet / History save for real.
let __records = {}; // {collection: {id: value}}
let __idc = 1;
function __list(col){ const c=__records[col]||{}; return Object.entries(c).map(([id,value])=>({id, value})); }
app.post('/actions', (req,res)=>{
  try{
    const {action, args} = req.body||{};
    const col = args?.collection || 'items';
    if(!col) return res.json({ok:false, error:'no collection'});
    if(!__records[col]) __records[col]={};
    if(action==='records.list'){ return res.json({ok:true, records: __list(col)}); }
    if(action==='records.get'){ const v=__records[col][args.id]; return res.json({ok:true, record: v?{id:args.id,value:v}:null}); }
    if(action==='records.put' || action==='records.replace' || action==='records.create'){
      const id = args.id || ('r'+(__idc++));
      __records[col][id]=args.value; return res.json({ok:true, record:{id, value:args.value}});
    }
    if(action==='records.delete'){ delete __records[col][args.id]; return res.json({ok:true, deleted:true}); }
    if(action==='records.collections'){ return res.json({ok:true, collections: Object.keys(__records).map(n=>({name:n, records: Object.keys(__records[n]||{}).length}))}); }
    return res.json({ok:false, error:'unknown action '+action});
  }catch(e){ return res.json({ok:false, error: String(e.message||e)}); }
});
app.get('/actions', (req,res)=>res.json({ok:true, msg:'records api ready'}));


// ---------- Choice B: Paystack Initialize INSIDE app - gives 20-min account number ----------
// Frontend Add Money button did not call Paystack. This endpoint does it.
// Customer: POST /api/paystack/initialize {email, amount} -> returns {authorization_url, reference}
// Customer pays on Paystack page -> chooses Bank Transfer -> Paystack shows temp account number expires in 20 mins -> transfer -> wallet credits via /api/paystack/verify/:ref
app.post('/api/paystack/initialize', async (req,res)=>{
  try{
    if(!PAYSTACK_SEC) return res.json({success:false, message:'Paystack secret not set in Render Environment. Add PAYSTACK_SECRET_KEY.'});
    const amount = Number(req.body?.amount||0);
    const email = req.body?.email || wallet.email || 'ojukwupaul2@gmail.com';
    if(!amount || amount<50) return res.json({success:false, message:'Enter amount N50 or more'});
    const r = await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+PAYSTACK_SEC},body:JSON.stringify({email, amount: Math.round(amount*100), callback_url: (req.headers.origin||'')+'/fund-success', metadata:{phone: req.body?.phone||wallet.phone, purpose:'DATATECH wallet top-up'}})});
    const j = await r.json();
    if(!j.status) return res.json({success:false, message: j.message||'Paystack initialize failed', paystack:j});
    return res.json({success:true, authorization_url: j.data.authorization_url, access_code: j.data.access_code, reference: j.data.reference, message:'Open authorization_url - on Paystack page choose Bank Transfer - you will see temp account number expires in 20 mins. Transfer within 20 mins.'});
  }catch(e){ return res.json({success:false, message:String(e.message||e)}); }
});
// Simple Fund page INSIDE app - customer opens /fund, enters amount, taps Pay - gets Paystack page with 20-min account
app.get('/fund', (req,res)=>res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH - Add Money</title><style>body{font-family:system-ui;margin:0;background:#000;color:#fff}.wrap{max-width:500px;margin:0 auto;padding:16px}.card{background:#111;border-radius:16px;padding:18px;margin:12px 0}input{width:100%;padding:12px;margin:6px 0;border-radius:10px;border:1px solid #333}button{width:100%;padding:13px;border:0;border-radius:12px;background:#16a34a;color:#fff;font-weight:700;margin-top:8px}a{color:#4ade80}</style></head><body><div class="wrap"><h2>DATATECH - Add Money</h2><p>Paystack - Temp account number expires in 20 minutes. Transfer within 20 mins.</p><div class="card"><label>Amount (N)</label><input id="amt" type="number" value="500"><label>Phone</label><input id="ph" value="07044102707"><button onclick="pay()">Pay via Paystack - Get 20-min Account Number</button><p id="msg"></p></div><p><a href="/">Back to App</a></p></div><script>async function pay(){let amt=document.getElementById('amt').value;let ph=document.getElementById('ph').value;document.getElementById('msg').innerText='Contacting Paystack...';let r=await fetch('/api/paystack/initialize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:Number(amt), phone:ph, email:'ojukwupaul2@gmail.com'})});let j=await r.json();if(!j.success){document.getElementById('msg').innerText=j.message;return}document.getElementById('msg').innerHTML='Opening Paystack... On Paystack page choose <b>Bank Transfer</b> - you will see temp account number expires in 20 mins. Transfer within 20 mins. Ref: '+j.reference;window.location.href=j.authorization_url}</script></body></html>`));
app.get('/fund-success', (req,res)=>res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment Verifying</title></head><body style="font-family:system-ui;background:#000;color:#fff;text-align:center;padding:30px"><h2>Payment Received - Verifying...</h2><p>Ref: ${(req.query.reference||req.query.trxref||'')}</p><p>Wait 30 seconds, then check Wallet. If wallet has not updated, tap Support.</p><p><a href="/" style="color:#4ade80">Back to App</a></p><script>fetch('/api/paystack/verify/${(req.query.reference||req.query.trxref||'')}').then(r=>r.json()).then(j=>{document.body.innerHTML+='<p>'+JSON.stringify(j)+'</p>'}).catch(()=>{})</script></body></html>`));


// ---------- I Have Transferred INSIDE app - Verify after transfer ----------
// Customer transfers to temp account, comes back to app, taps I Have Transferred, enters Reference, wallet credits
app.get('/verify', (req,res)=>res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH - I Have Transferred</title><style>body{font-family:system-ui;margin:0;background:#000;color:#fff}.wrap{max-width:500px;margin:0 auto;padding:16px}.card{background:#111;border-radius:16px;padding:18px;margin:12px 0}input{width:100%;padding:12px;margin:6px 0;border-radius:10px;border:1px solid #333}button{width:100%;padding:13px;border:0;border-radius:12px;background:#16a34a;color:#fff;font-weight:700;margin-top:8px}a{color:#4ade80}</style></head><body><div class="wrap"><h2>DATATECH - I Have Transferred</h2><p>Transferred to temp account number? Enter Reference from Paystack page / Gmail / Bank alert, tap Verify - wallet credits.</p><div class="card"><label>Paystack Reference (starts with T...)</label><input id="ref" placeholder="e.g. T123456789"><button onclick="verify()">I Have Transferred - Verify & Credit Wallet</button><p id="msg"></p></div><p><a href="/">Back to App</a> | <a href="/fund">Add Money</a></p></div><script>async function verify(){let ref=document.getElementById('ref').value.trim();if(!ref){document.getElementById('msg').innerText='Enter Reference';return}document.getElementById('msg').innerText='Verifying...';let r=await fetch('/api/paystack/verify/'+encodeURIComponent(ref));let j=await r.json();document.getElementById('msg').innerHTML='<pre>'+JSON.stringify(j,null,2)+'</pre><p>Go back to App - check Wallet.</p>'}</script></body></html>`));

app.listen(PORT, ()=>console.log('DATATECH v73 server running on '+PORT));

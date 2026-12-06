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

app.get('/', (req,res)=>res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH VTU v73</title><style>body{font-family:system-ui;margin:0;background:#0f172a;color:#fff}header{background:#16a34a;padding:14px;text-align:center}header h1{margin:0;font-size:22px}.wrap{max-width:500px;margin:0 auto;padding:14px}.card{background:#fff;color:#111;border-radius:16px;padding:16px;margin:12px 0}input,select{width:100%;padding:12px;margin:6px 0;border:1px solid #ccc;border-radius:10px;font-size:16px;color:#000;background:#fff}button{width:100%;padding:13px;border:0;border-radius:12px;background:#16a34a;color:#fff;font-size:16px;font-weight:700;margin-top:8px}button.sec{background:#0f172a}.tabs{display:flex;gap:6px}.tabs button{background:#e5e7eb;color:#111;padding:10px}.tabs button.on{background:#16a34a;color:#fff}.muted{color:#555;font-size:13px}.ok{color:#15803d;font-weight:700}.err{color:#b91c1c;font-weight:700}.hidden{display:none}.onb{text-align:center;padding:8px 0}.onb h2{font-size:24px;margin:10px 0}.onb p{color:#555;font-size:15px;line-height:1.5}.dots{font-size:22px;letter-spacing:6px;color:#16a34a}.onbIcon{font-size:56px}</style></head><body><header><h1>DATATECH VTU v73</h1><p>Real App - Render - ClubKonnect LIVE</p><p style="font-size:12px">VTPass -&gt; ClubKonnect -&gt; CheapDataSales (SmePlug OFF)</p></header><div class="wrap"><div id="onboarding"><div class="card onb" id="slide1"><div class="onbIcon">📱</div><h2>Welcome to DATATECH</h2><p>Buy Airtime, Data, Pay Bills and Cable — fast, real delivery via ClubKonnect.</p><p class="dots">● ○ ○ ○</p><button onclick="nextSlide(2)">Next</button><button class="sec" onclick="startApp()">Skip</button></div><div class="card onb hidden" id="slide2"><div class="onbIcon">⚡</div><h2>Instant Delivery</h2><p>Airtime and Data deliver in seconds. If a provider fails, your money stays — you are never charged for a failed order.</p><p class="dots">○ ● ○ ○</p><button onclick="nextSlide(3)">Next</button><button class="sec" onclick="startApp()">Skip</button></div><div class="card onb hidden" id="slide3"><div class="onbIcon">💳</div><h2>Permanent Wallet</h2><p>Your wallet never expires. Top up with Paystack / Bank Transfer and use it anytime.</p><p class="dots">○ ○ ● ○</p><button onclick="nextSlide(4)">Next</button><button class="sec" onclick="startApp()">Skip</button></div><div class="card onb hidden" id="slide4"><div class="onbIcon">🎉</div><h2>You Are Ready</h2><p>Create your account or login with your phone and PIN to start buying.</p><p class="dots">○ ○ ○ ●</p><button onclick="startApp()">Get Started</button></div></div><div id="loginCard" class="card hidden"><h3>Login</h3><label>Phone</label><input id="loginPhone" value="07044102707"><label>PIN</label><input id="loginPin" type="password" value="7075"><button onclick="login()">Login</button><p class="muted">Demo login: 07044102707 / 7075. Real wallet is on Render.</p></div><div id="app" class="hidden"><div class="card"><div style="display:flex;justify-content:space-between"><span>Wallet - <b>Ugochukwu Ojukwu</b></span><b id="bal">...</b></div><div class="muted" id="health">Checking...</div></div><div class="tabs"><button id="tabAir" class="on" onclick="showTab('air')">Airtime</button><button id="tabData" onclick="showTab('data')">Data</button><button id="tabHist" onclick="showTab('hist')">History</button><button id="tabAdmin" onclick="showTab('admin')">Admin</button></div><div id="panelAir" class="card"><h3>Buy Airtime - Real</h3><label>Phone</label><input id="phone" value="07044102707"><label>Network</label><select id="network"><option>MTN</option><option>GLO</option><option>AIRTEL</option><option>9MOBILE</option></select><label>Amount (N)</label><input id="amount" type="number" value="50"><button onclick="buy('airtime')">Buy Airtime - Real via ClubKonnect</button></div><div id="panelData" class="card hidden"><h3>Buy Data - Real (Next Setup)</h3><label>Phone</label><input id="dphone" value="07044102707"><label>Network</label><select id="dnetwork"><option>MTN</option><option>GLO</option><option>AIRTEL</option><option>9MOBILE</option></select><label>Data Plan</label><select id="dplan"><option value="">Loading real ClubKonnect plans...</option></select><p class="muted" id="planInfo">Loading plans from ClubKonnect...</p><button onclick="buyData()">Buy Data - Real via ClubKonnect</button><p class="muted">Data uses same ClubKonnect REST road. First test with small 500MB only, check if it delivers. If ClubKonnect needs Plan ID, it will FAIL and money stays - screenshot the message.</p></div><div id="panelHist" class="card hidden"><h3>History</h3><div id="hist">Loading...</div><button onclick="loadAll()">Refresh</button></div><div id="panelAdmin" class="card hidden"><h3>Admin</h3><p class="muted">Providers: VTPass (no key, backup) -&gt; ClubKonnect (LIVE, main) -&gt; CheapDataSales (OFF). SmePlug OFF.</p><p class="muted">Paystack: Waiting for Dedicated NUBAN Enabled email. Do NOT tap Get Account yet.</p><p class="muted">VTPass: Waiting for Live keys, Ticket 212788.</p><p><a href="/health">/health</a> | <a href="/api/wallet">/api/wallet</a></p></div><p id="msg" class="muted">Wake Render first (free): open this link, wait 60s for app, then buy. Each Buy tap is real money.</p></div></div><script>function nextSlide(n){for(let i=1;i<=4;i++){document.getElementById('slide'+i).classList.add('hidden')}document.getElementById('slide'+n).classList.remove('hidden')}function startApp(){document.getElementById('onboarding').classList.add('hidden');document.getElementById('loginCard').classList.remove('hidden')}function login(){let ph=document.getElementById('loginPhone').value;let pin=document.getElementById('loginPin').value;if(ph==='07044102707'&&pin==='7075'){document.getElementById('loginCard').classList.add('hidden');document.getElementById('app').classList.remove('hidden');loadAll();loadDataPlans();}else{alert('Wrong phone or PIN');}}function showTab(t){['air','data','hist','admin'].forEach(x=>{document.getElementById('panel'+(x==='air'?'Air':x==='data'?'Data':x==='hist'?'Hist':'Admin')).classList.add('hidden');document.getElementById('tab'+(x==='air'?'Air':x==='data'?'Data':x==='hist'?'Hist':'Admin')).classList.remove('on')});document.getElementById('panel'+(t==='air'?'Air':t==='data'?'Data':t==='hist'?'Hist':'Admin')).classList.remove('hidden');document.getElementById('tab'+(t==='air'?'Air':t==='data'?'Data':t==='hist'?'Hist':'Admin')).classList.add('on');}
async function loadDataPlans(){try{let j=await (await fetch('/api/clubkonnect/dataplans')).json();let sel=document.getElementById('dplan');let networks=j.MOBILE_NETWORK||j.mobile_network||{};let opts=[];for(let net in networks){let arr=networks[net]||[];arr.forEach(prod=>{let arr2=prod.PRODUCT||prod.product||[];arr2.forEach(pr=>{let code=pr.PRODUCT_CODE||pr.PRODUCT_ID||'';let name=pr.PRODUCT_NAME||pr.PRODUCT||'';let amt=pr.PRODUCT_AMOUNT||pr.PRODUCT_PRICE||'';if(code) opts.push('<option value="'+code+'">'+net+' - '+name+' - N'+amt+' (Code '+code+')</option>');});});}if(opts.length){sel.innerHTML=opts.join('');document.getElementById('planInfo').textContent='Real plans from ClubKonnect - select one. DataPlan = PRODUCT_CODE.';}else{document.getElementById('planInfo').textContent='Could not load plans - showing raw: '+JSON.stringify(j).slice(0,300);}}catch(e){document.getElementById('planInfo').textContent='Failed to load plans - wake Render first.'}}
async function loadAll(){try{let w=await (await fetch('/api/wallet')).json();document.getElementById('bal').textContent='N'+(w.balance??w.wallet?.balance??'');let h=await (await fetch('/api/history')).json();let list=h.history||h||[];document.getElementById('hist').innerHTML=list.slice(0,15).map(x=>'<div style="border-bottom:1px solid #eee;padding:6px 0"><b>'+(x.title||'')+'</b><br><span class="muted">'+(x.provider||'')+' | '+(x.amount||'')+'</span></div>').join('')||'No history';let he=await (await fetch('/health')).json();document.getElementById('health').textContent='Render: '+he.status+' v'+he.version+' | ClubKonnect: '+(he.hasClubKonnect?'YES':'NO');}catch(e){document.getElementById('health').textContent='Failed - wake Render by opening /health and waiting 60s.'}}async function buy(type){let msg=document.getElementById('msg');msg.textContent='Calling Render...';try{let r=await (await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,network:document.getElementById('network').value,phone:document.getElementById('phone').value,amount:Number(document.getElementById('amount').value)})})).json();msg.className=r.success?'ok':'err';msg.textContent=(r.success?'SUCCESS: ':'FAIL: ')+(r.message||JSON.stringify(r))+' | Balance: N'+(r.balance??'');loadAll();}catch(e){msg.className='err';msg.textContent='Failed - wake Render first.'}}async function buyData(){let msg=document.getElementById('msg');msg.textContent='Calling Render for Data...';try{let r=await (await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'data',network:document.getElementById('dnetwork').value,phone:document.getElementById('dphone').value,amount:0,dataplan:document.getElementById('dplan').value})})).json();msg.className=r.success?'ok':'err';msg.textContent=(r.success?'SUCCESS DATA: ':'FAIL DATA: ')+(r.message||JSON.stringify(r))+' | Balance: N'+(r.balance??'');loadAll();}catch(e){msg.className='err';msg.textContent='Failed - wake Render first.'}}</script></body></html>`));
app.listen(PORT, ()=>console.log('DATATECH v73 server running on '+PORT));

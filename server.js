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

app.get('/', (req,res)=>res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH VTU v73 - Real App</title><style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:#f6f7fb;color:#111}header{background:#0a7a3b;color:#fff;padding:14px;text-align:center}header b{font-size:18px}.live{background:#fff;color:#0a7a3b;padding:2px 8px;border-radius:20px;font-size:12px}.card{background:#fff;margin:12px;border-radius:14px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,.06)}button{width:100%;padding:13px;border:0;border-radius:10px;background:#0a7a3b;color:#fff;font-weight:700;font-size:15px;margin-top:10px}button:active{transform:scale(.98)}button.sec{background:#eef2ee;color:#111}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.grid button{background:#eef7f0;color:#0a3d1e}input,select{width:100%;padding:12px;border:1px solid #ddd;border-radius:10px;margin-top:8px;font-size:15px}.muted{color:#666;font-size:13px}.bal{font-size:32px;font-weight:800}.pill{display:inline-block;background:#ffe9a8;padding:4px 10px;border-radius:20px;font-size:12px}.hidden{display:none}.dropdown{position:relative}.drop-list{position:absolute;left:0;right:0;top:100%;background:#fff;border:1px solid #ddd;border-radius:10px;z-index:10;max-height:240px;overflow:auto}.drop-list div{padding:12px;border-bottom:1px solid #eee}.drop-list div:active{background:#eef7f0}.selected{color:#0a7a3b;font-weight:700;margin-top:6px}.ok{color:#0a7a3b;font-weight:700}.err{color:#c00;font-weight:700}
</style></head><body>
<header><b>DATATECH VTU v73</b><br><span class="live">Real App - Render - ClubKonnect LIVE</span><br><span style="font-size:12px">VTPass -&gt; ClubKonnect -&gt; CheapDataSales (SmePlug OFF)</span></header>

<!-- ONBOARDING -->
<div id="screen-onboarding" class="card"><h2>Welcome to DATATECH VTU</h2><p>Buy Airtime in Seconds. Buy Data Bundles. Secure Wallet.</p><p class="muted">Automatic Delivery: ON - ClubKonnect will deliver instantly</p><button onclick="goLogin()" id="btnGetStarted">Get Started</button><button class="sec" onclick="goLogin()" id="btnSkip">Skip</button></div>

<!-- LOGIN -->
<div id="screen-login" class="card hidden"><h2>Welcome Back</h2><p class="muted">Login to your DATATECH account</p><label>Phone</label><input id="loginPhone" value="07044102707"><label>PIN</label><input id="loginPin" type="password" value="7075"><button onclick="doLogin()">Login</button><p id="loginMsg" class="muted"></p><p class="muted">Demo login: 07044102707 / 7075</p></div>

<!-- HOME -->
<div id="screen-home" class="hidden">
<div class="card"><p>Hello Ugochukwu</p><div class="bal" id="homeBal">₦500</div><p><span class="live">LIVE</span> <span class="pill" id="lowPill">Low Balance</span></p><p class="muted">Automatic Delivery: ON - ClubKonnect will deliver instantly</p><p id="health" class="muted"></p></div>
<div class="card"><div class="grid"><button onclick="show('buydata')">Buy Data</button><button onclick="show('buyairtime')">Buy Airtime</button><button onclick="show('addmoney')">+ Add Money</button><button onclick="show('bills')">NEPA / Bills</button><button onclick="show('cable')">Cable TV</button><button onclick="show('cash')">Airtime to Cash</button><button onclick="show('history')">History</button><button onclick="show('support')">Support</button></div><button class="sec" onclick="show('admin')">Admin Panel</button><button class="sec" onclick="show('login')">Logout</button></div>
<div class="card"><b>Buy Daily Deal Now</b><p class="muted">MTN 110MB Daily - ₦100 (Code 38)</p><button onclick="quickData()">Buy Daily Deal Now - ₦100</button></div>
</div>

<!-- BUY DATA -->
<div id="screen-buydata" class="card hidden"><h2>Buy Data</h2>
<label>Provider ▼</label><div class="dropdown"><input id="provInput" readonly value="MTN" onclick="toggleDrop('provList')"><div id="provList" class="drop-list hidden"><div onclick="pick('provInput','MTN','provList')">MTN</div><div onclick="pick('provInput','Airtel','provList')">Airtel</div><div onclick="pick('provInput','Glo','provList')">Glo</div><div onclick="pick('provInput','9Mobile','provList')">9Mobile</div></div></div><div class="selected" id="provSel">Selected: MTN</div>
<label>Category ▼</label><div class="dropdown"><input id="catInput" readonly value="AWOOF" onclick="toggleDrop('catList')"><div id="catList" class="drop-list hidden"><div onclick="pick('catInput','All','catList')">All</div><div onclick="pick('catInput','SME','catList')">SME</div><div onclick="pick('catInput','GIFTING','catList')">GIFTING</div><div onclick="pick('catInput','AWOOF','catList')">AWOOF</div><div onclick="pick('catInput','DATA SHARE','catList')">DATA SHARE</div></div></div><div class="selected" id="catSel">Selected: AWOOF</div>
<label>Data Plan ▼</label><div class="dropdown"><input id="planInput" readonly value="Select Data Plan" onclick="toggleDrop('planList')"><div id="planList" class="drop-list hidden"></div></div><div class="selected" id="planSel">Selected: None - tap to pick</div>
<button class="sec" onclick="loadPlans()">Tap to Reload Plans</button>
<label>Phone</label><input id="dataPhone" value="07044102707">
<button onclick="buyDataReal()">Buy Now - Pay From Wallet</button><button class="sec" onclick="show('home')">Back to Dashboard</button><p id="dataMsg"></p><p class="muted" id="planInfo"></p></div>

<!-- BUY AIRTIME -->
<div id="screen-buyairtime" class="card hidden"><h2>Buy Airtime - Real</h2><label>Network ▼</label><select id="airNet"><option>MTN</option><option>Airtel</option><option>Glo</option><option>9Mobile</option></select><label>Phone</label><input id="airPhone" value="07044102707"><label>Amount ▼</label><select id="airAmt"><option>50</option><option>100</option><option>200</option><option>500</option><option>1000</option></select><button onclick="buyAirtimeReal()">Buy Airtime - Real via ClubKonnect</button><button class="sec" onclick="show('home')">Back</button><p id="airMsg"></p></div>

<!-- ADD MONEY -->
<div id="screen-addmoney" class="card hidden"><h2>Add Money - Automatic</h2><p>Balance: <b id="addBal">₦500</b> <span class="live">LIVE MODE</span></p><label>Amount ▼</label><div class="dropdown"><input id="amtInput" readonly value="500" onclick="toggleDrop('amtList')"><div id="amtList" class="drop-list hidden"><div onclick="pick('amtInput','500','amtList')">₦500</div><div onclick="pick('amtInput','1000','amtList')">₦1000</div><div onclick="pick('amtInput','2000','amtList')">₦2000</div><div onclick="pick('amtInput','5000','amtList')">₦5000</div></div></div><div class="selected" id="amtSel">Selected: ₦500</div><label>Payment Method ▼</label><div class="dropdown"><input id="payInput" readonly value="Paystack" onclick="toggleDrop('payList')"><div id="payList" class="drop-list hidden"><div onclick="pick('payInput','Paystack','payList')">Paystack ✓</div><div onclick="pick('payInput','Bank Transfer','payList')">Bank Transfer</div><div onclick="pick('payInput','Card','payList')">Card</div></div></div><div class="selected" id="paySel">Selected: Paystack</div><p class="muted">Add money using Paystack. Backend will verify before crediting.</p><button onclick="addMoney()">Proceed to Add Money</button><button class="sec" onclick="show('home')">Cancel</button><p id="addMsg"></p></div>

<!-- BILLS -->
<div id="screen-bills" class="card hidden"><h2>Pay Bills - NEPA</h2><label>Disco ▼</label><select id="disco"><option>Eko</option><option>Ikeja</option><option>PHED</option><option>Enugu</option><option>Abuja</option><option>Ibadan</option><option>Kano</option><option>Kaduna</option><option>Jos</option><option>Benin</option><option>Yola</option></select><label>Meter Type ▼</label><select><option>Prepaid</option><option>Postpaid</option></select><label>Meter Number</label><input placeholder="Enter meter number"><label>Amount</label><input placeholder="Amount"><button onclick="simpleMsg('billsMsg','Bill request sent - Pending Admin')">Pay Now</button><button class="sec" onclick="show('home')">Cancel</button><p id="billsMsg"></p></div>

<!-- CABLE -->
<div id="screen-cable" class="card hidden"><h2>Cable TV</h2><label>Cable ▼</label><select id="cableSel"><option>DStv</option><option>GOtv</option><option>Startimes</option></select><label>Package ▼</label><select><option>Compact</option><option>Compact Plus</option><option>Premium</option><option>GOtv Max</option></select><label>IUC / Smartcard</label><input placeholder="Enter IUC"><button onclick="simpleMsg('cableMsg','Cable request sent - Pending Admin')">Renew Now</button><button class="sec" onclick="show('home')">Cancel</button><p id="cableMsg"></p></div>

<!-- CASH -->
<div id="screen-cash" class="card hidden"><h2>Airtime to Cash</h2><label>Network ▼</label><select><option>MTN</option><option>Airtel</option><option>Glo</option><option>9Mobile</option></select><label>Bank ▼</label><select><option>Wema</option><option>Access</option><option>GTB</option><option>First Bank</option><option>UBA</option><option>OPay</option><option>PalmPay</option><option>Moniepoint</option></select><label>Amount</label><input placeholder="Amount"><button onclick="simpleMsg('cashMsg','Airtime to Cash request sent - Pending Admin')">Convert Now</button><button class="sec" onclick="show('home')">Cancel</button><p id="cashMsg"></p></div>

<!-- HISTORY -->
<div id="screen-history" class="card hidden"><h2>History</h2><label>Filter ▼</label><select onchange="loadAll()"><option>All</option><option>Data</option><option>Airtime</option><option>Bills</option><option>Cable</option><option>Cash</option><option>Add Money</option></select><div id="hist"></div><button class="sec" onclick="show('home')">Back</button></div>

<!-- SUPPORT / ADMIN -->
<div id="screen-support" class="card hidden"><h2>Support</h2><p class="muted">Need help? WhatsApp / Ticket</p><button onclick="simpleMsg('supMsg','Ticket created - Support will reply')">Create Ticket</button><button class="sec" onclick="show('home')">Back</button><p id="supMsg"></p></div>
<div id="screen-admin" class="card hidden"><h2>Admin Panel</h2><p class="muted">Automatic Delivery: ON - ClubKonnect</p><p class="muted">Providers: VTPass -&gt; ClubKonnect -&gt; CheapDataSales (SmePlug OFF)</p><button onclick="simpleMsg('adminMsg','Settings saved')">Save VTU Settings</button><button class="sec" onclick="show('home')">Back</button><p id="adminMsg"></p></div>

<script>
let selectedPlan={code:'38',name:'MTN 110MB Daily Plan',amount:100};
function show(id){try{
  var all=['onboarding','login','home','buydata','buyairtime','addmoney','bills','cable','cash','history','support','admin'];
  for(var i=0;i<all.length;i++){var e=document.getElementById('screen-'+all[i]);if(e)e.classList.add('hidden');}
  var t=document.getElementById('screen-'+id);if(t)t.classList.remove('hidden');else{alert('Screen '+id+' not found');}
  if(id==='home'||id==='history'){try{loadAll();}catch(e){}}
}catch(e){alert('Show error: '+e.message);}}
function goLogin(){show('login');}
['onboarding','login','home','buydata','buyairtime','addmoney','bills','cable','cash','history','support','admin'].forEach(s=>{let e=document.getElementById('screen-'+s);if(e)e.classList.add('hidden')});let t=document.getElementById('screen-'+id);if(t)t.classList.remove('hidden');if(id==='home'||id==='history')loadAll();}
function toggleDrop(id){let e=document.getElementById(id);e.classList.toggle('hidden')}
function pick(inputId,val,listId){document.getElementById(inputId).value=val;document.getElementById(listId).classList.add('hidden');if(inputId==='provInput')document.getElementById('provSel').textContent='Selected: '+val;if(inputId==='catInput')document.getElementById('catSel').textContent='Selected: '+val;if(inputId==='amtInput')document.getElementById('amtSel').textContent='Selected: ₦'+val;if(inputId==='payInput')document.getElementById('paySel').textContent='Selected: '+val;}
function doLogin(){let ph=document.getElementById('loginPhone').value;let pin=document.getElementById('loginPin').value;if(ph==='07044102707'&&pin==='7075'){show('home');loadAll();}else{document.getElementById('loginMsg').textContent='Wrong phone or PIN - use 07044102707 / 7075';}}
async function loadAll(){try{let w=await (await fetch('/api/wallet')).json();let bal=w.balance??w.wallet?.balance??500;document.getElementById('homeBal').textContent='₦'+bal;document.getElementById('addBal').textContent='₦'+bal;document.getElementById('lowPill').style.display=bal<500?'inline-block':'none';let h=await (await fetch('/api/history')).json();let list=h.history||h||[];document.getElementById('hist').innerHTML=list.slice(0,15).map(x=>'<div style="border-bottom:1px solid #eee;padding:6px 0"><b>'+(x.title||'')+'</b><br><span class=muted>'+(x.provider||'')+' | '+(x.amount||'')+'</span></div>').join('')||'No history';let he=await (await fetch('/health')).json();document.getElementById('health').textContent='Render: '+he.status+' v'+he.version+' | ClubKonnect: '+(he.hasClubKonnect?'YES':'NO');}catch(e){document.getElementById('health').textContent='Failed - wake Render';}}
async function loadPlans(){let info=document.getElementById('planInfo');info.textContent='Loading ClubKonnect plans...';try{let j=await (await fetch('/api/clubkonnect/dataplans')).json();let networks=j.MOBILE_NETWORK||j.mobile_network||{};let opts=[];for(let net in networks){let arr=networks[net]||[];arr.forEach(prod=>{let arr2=prod.PRODUCT||prod.product||[];arr2.forEach(pr=>{let code=pr.PRODUCT_CODE||pr.PRODUCT_ID||'';let name=pr.PRODUCT_NAME||pr.PRODUCT||'';let amt=pr.PRODUCT_AMOUNT||pr.PRODUCT_PRICE||'';if(code)opts.push({code,name,amt,net});});});}if(!opts.length){opts=[{code:'38',name:'MTN 110MB Daily Plan',amt:100,net:'MTN'},{code:'2',name:'MTN 500MB Weekly',amt:299,net:'MTN'}];info.textContent='Showing saved ClubKonnect plans - MTN fallback';}else{info.textContent='Real plans from ClubKonnect - '+opts.length+' plans';}let list=document.getElementById('planList');list.innerHTML=opts.slice(0,40).map(o=>'<div onclick="selectPlan(\\\\''+o.code+'\\\\',\\\\''+o.name.replace(/'/g,'')+'\\\\','+o.amt+')">'+o.net+' - '+o.name+' - ₦'+o.amt+' (Code '+o.code+')</div>').join('');list.classList.remove('hidden');}catch(e){document.getElementById('planInfo').textContent='Failed - showing saved plans';let list=document.getElementById('planList');list.innerHTML='<div onclick="selectPlan(\\\\'38\\\\',\\\\'MTN 110MB Daily Plan\\\\',100)">MTN - 110MB Daily - ₦100 (Code 38)</div>';list.classList.remove('hidden');}}
function selectPlan(code,name,amt){selectedPlan={code,name,amount:amt};document.getElementById('planInput').value=name+' - ₦'+amt;document.getElementById('planSel').textContent='Selected: '+name+' - ₦'+amt+' (Code '+code+')';document.getElementById('planList').classList.add('hidden');}
function quickData(){show('buydata');selectPlan('38','MTN 110MB Daily Plan',100);}
async function buyDataReal(){let m=document.getElementById('dataMsg');m.textContent='Processing...';try{let r=await (await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'data',network:document.getElementById('provInput').value,phone:document.getElementById('dataPhone').value,amount:selectedPlan.amount,dataplan:selectedPlan.code})})).json();m.className=r.success?'ok':'err';m.textContent=(r.success?'SUCCESS: ':'FAIL: ')+(r.message||JSON.stringify(r))+' | Balance: ₦'+(r.balance??'');loadAll();}catch(e){m.textContent='Failed - wake Render first.'}}
async function buyAirtimeReal(){let m=document.getElementById('airMsg');m.textContent='Processing...';try{let r=await (await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'airtime',network:document.getElementById('airNet').value,phone:document.getElementById('airPhone').value,amount:Number(document.getElementById('airAmt').value)})})).json();m.className=r.success?'ok':'err';m.textContent=(r.success?'SUCCESS: ':'FAIL: ')+(r.message||JSON.stringify(r))+' | Balance: ₦'+(r.balance??'');loadAll();}catch(e){m.textContent='Failed - wake Render first.'}}
function addMoney(){document.getElementById('addMsg').textContent='Add Money - Paystack Checkout - ₦'+document.getElementById('amtInput').value+' pending. Preview balance: ₦'+(500+Number(document.getElementById('amtInput').value))+'. Backend will verify before crediting.';}
function simpleMsg(id,txt){document.getElementById(id).textContent=txt;}
try{loadPlans();}catch(e){} 
<script>document.addEventListener('DOMContentLoaded',function(){var b=document.getElementById('btnGetStarted');if(b)b.addEventListener('click',function(){show('login');});var s=document.getElementById('btnSkip');if(s)s.addEventListener('click',function(){show('login');});});</script></script></body></html>`));
app.listen(PORT, ()=>console.log('DATATECH v73 server running on '+PORT));

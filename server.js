// DATATECH VTU v73 - Full App + Server in one file
const express = require('express');
const cors = require('cors');
require('dotenv').config();
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
const PORT = process.env.PORT || 3000;
const VTPASS_BASE = process.env.VTPASS_LIVE_API_KEY ? 'https://vtpass.com/api' : 'https://sandbox.vtpass.com/api';
const VTPASS_KEY = process.env.VTPASS_LIVE_API_KEY || process.env.VTPASS_API_KEY || '';
const VTPASS_PUB = process.env.VTPASS_LIVE_PUBLIC_KEY || process.env.VTPASS_PUBLIC_KEY || '';
const VTPASS_SEC = process.env.VTPASS_LIVE_SECRET_KEY || process.env.VTPASS_SECRET_KEY || '';
const SMEPLUG_KEY = process.env.SMEPLUG_API_KEY || '';
const SMEPLUG_BASE = 'https://smeplug.com/api/v1';
const CHEAP_KEY = process.env.CHEAPDATASALES_API_KEY || process.env.CHEAPDATA_API_KEY || '';
const CHEAP_BASE = 'https://api.cheapdatasales.com/api/v1';
const PAYSTACK_SEC = process.env.PAYSTACK_SECRET_KEY || '';
let wallet = { phone: '07044102707', name: 'Ugochukwu Ojukwu', email: 'ojukwupaul2@gmail.com', customerCode: 'CUS_g6hccc68dtiliqr', balance: 500 };
let history = [
  { id: 'tx1', date: '04/12/2026', title: 'MTN Airtime N100.00', amount: -103, kind: 'debit', provider: 'CheapDataSales', ref: 'AT1796338922690' },
  { id: 'tx2', date: '04/12/2026', title: 'MTN 500MB Data', amount: -280, kind: 'debit', provider: 'CheapDataSales', ref: 'DT1796339469623' },
  { id: 'refund1', date: '04/12/2026', title: 'Refund - MTN 500MB Data failed - not delivered', amount: 280, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-DT1796339469623' },
  { id: 'refund2', date: '04/12/2026', title: 'Refund - MTN Airtime N100 failed - not delivered', amount: 103, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-AT1796338922690' },
  { id: 'refund3', date: '04/12/2026', title: 'Refund - MTN Airtime N100 SmePlug failed', amount: 103, kind: 'credit', provider: 'SmePlug', ref: 'REFUND-AT1796342235120' },
];
let permanentAccount = { number: '', bank: 'Wema Bank', name: 'Ugochukwu Ojukwu', customerCode: 'CUS_g6hccc68dtiliqr', status: 'not_assigned' };
let providerSettings = { vtpassEnabled: true, smeplugEnabled: true, cheapEnabled: true, order: ['VTPass','SmePlug','CheapDataSales'] };
const VTPASS_DATA = { MTN: { serviceID: 'mtn-data', variation: 'mtn-10mb-100', name: 'MTN 10MB - 100', price: 100 }, AIRTEL: { serviceID: 'airtel-data', variation: 'airt-50', name: 'Airtel 50MB - 100', price: 100 }, GLO: { serviceID: 'glo-data', variation: 'glo100', name: 'GLO 100MB - 200', price: 200 }, '9MOBILE': { serviceID: 'etisalat-data', variation: 'eti-100', name: '9mobile 100MB - 100', price: 100 } };
const VTPASS_AIRTIME = { MTN: 'MTN', AIRTEL: 'AIRTEL', GLO: 'GLO', '9MOBILE': 'ETISALAT' };
function ref(prefix){ return prefix + Date.now() + Math.random().toString(36).slice(2,6).toUpperCase(); }
function today(){ return new Date().toLocaleDateString('en-GB'); }
async function vtpassBuy(type, network, phone, amount){
  if(!VTPASS_KEY || !providerSettings.vtpassEnabled) return { ok:false, reason:'VTPass key not set or disabled' };
  const request_id = ref('');
  let payload;
  if(type==='airtime') payload={request_id, serviceID: VTPASS_AIRTIME[network]||'MTN', amount, phone};
  else { const p=VTPASS_DATA[network]; if(!p) return {ok:false, reason:'No VTPass plan'}; payload={request_id, serviceID:p.serviceID, variation_code:p.variation, amount:p.price, phone}; }
  try{ const r=await fetch(VTPASS_BASE+'/pay',{method:'POST',headers:{'Content-Type':'application/json','api-key':VTPASS_KEY,'public-key':VTPASS_PUB,'secret-key':VTPASS_SEC},body:JSON.stringify(payload)}); const j=await r.json().catch(()=>({})); return { ok: j.code==='000', data:j, request_id }; }catch(e){ return { ok:false, reason:String(e) }; }
}
async function smeplugBuy(type, network, phone, amount){
  if(!SMEPLUG_KEY || !providerSettings.smeplugEnabled) return { ok:false, reason:'SmePlug key not set or disabled' };
  const endpoint = type==='airtime' ? SMEPLUG_BASE+'/airtime' : SMEPLUG_BASE+'/data';
  try{ const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+SMEPLUG_KEY},body:JSON.stringify({network, phone, amount, plan: type})}); const j=await r.json().catch(()=>({})); const ok = j.status===true || j.success===true || j.code==='000'; return { ok, data:j, request_id: j.request_id || ref('SME') }; }catch(e){ return { ok:false, reason:String(e) }; }
}
async function cheapBuy(type, network, phone, amount){
  if(!CHEAP_KEY || !providerSettings.cheapEnabled) return { ok:false, reason:'CheapDataSales key not set or disabled' };
  try{ const r=await fetch(CHEAP_BASE+'/buy',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+CHEAP_KEY},body:JSON.stringify({type, network, phone, amount})}); const j=await r.json().catch(()=>({})); const ok = j.status===true || j.success===true; return { ok, data:j, request_id: j.ref || ref('CD') }; }catch(e){ return { ok:false, reason:String(e) }; }
}
const APP_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH VTU v73</title><style>body{margin:0;font-family:Arial;background:#f4f6fb} .topbar{display:flex;justify-content:space-between;padding:14px 16px;background:#fff} .logo{font-size:26px;font-weight:900} .logo span{color:#00c853} .card{background:#fff;margin:14px;border-radius:16px;padding:18px} .slide{display:none;text-align:center;padding:18px;min-height:300px} .slide.on{display:block} .pic{font-size:90px} .buy{width:100%;padding:15px;border:0;border-radius:12px;background:#00c853;color:#fff;font-size:18px;font-weight:900} input,select{width:100%;padding:13px;margin:6px 0 14px;border:1px solid #ddd;border-radius:10px} .nav{display:flex;gap:10px;padding:0 16px} .nav button{flex:1;padding:13px;border:0;border-radius:12px;font-weight:800} .next{background:#2563eb;color:#fff} .small{color:#666;font-size:13px}</style></head><body>
<div id="onboard"><div class="topbar"><div class="logo">DATA<span>TECH</span> v73</div><button onclick="finish()">Skip &rarr;</button></div>
<div class="slide on" style="background:#dbeafe"><div class="pic">📱</div><h2>1. Cheap Data Bundles</h2><p>Buy MTN, Glo, Airtel and 9mobile data at the cheapest price. Starting from ₦220 only.</p></div>
<div class="slide" style="background:#ffedd5"><div class="pic">🧾</div><h2>2. Utility Bill Payments</h2><p>Pay for electricity, water, cable TV, and more in seconds from your home.</p></div>
<div class="slide" style="background:#dbeafe"><div class="pic">📺</div><h2>3. Cable TV</h2><p>Renew DSTV, GOTV, and Startimes instantly. No stress, no queue.</p></div>
<div class="slide" style="background:#ede9fe"><div class="pic">💵</div><h2>4. Airtime to Cash</h2><p>Convert your excess airtime to real cash instantly. Best rate is 85%.</p></div>
<div class="nav"><button onclick="prev()">Prev</button><button class="next" onclick="next()">Next &rarr;</button></div><p style="text-align:center" class="small">Swipe or use Prev / Next. Auto-scrolls.</p></div>
<div id="loginBox" style="display:none"><div class="card"><h1>Welcome Back</h1><p class="small">Login to your DATATECH account</p><label>Phone Number</label><input id="loginPhone" placeholder="07044102707"><label>Password</label><input id="loginPass" type="password" placeholder="Enter your password"><button class="buy" onclick="doLogin()">Login</button><div id="loginMsg"></div></div></div>
<div id="buyBox" style="display:none"><div class="card"><h2>Hello Ugochukwu</h2><p class="small"><span id="serverStatus">Server: Checking...</span></p><h3>WALLET BALANCE</h3><h1 id="walletBal">₦500.00</h1><p class="small" id="walletMsg"></p><label>Type</label><select id="type"><option value="data">Data</option><option value="airtime">Airtime</option></select><label>Network</label><select id="network"><option>MTN</option><option>AIRTEL</option><option>GLO</option><option>9MOBILE</option></select><label>Phone Number</label><input id="phone" placeholder="07044102707"><label>Amount</label><input id="amount" placeholder="100"><button class="buy" onclick="buyNow()">Buy Now</button><div id="msg"></div></div><div class="card"><h3>History</h3><div id="hist"></div></div><div class="card"><h3>Add Money - Permanent Account</h3><p class="small">MY PERMANENT DATATECH ACCOUNT - NEVER EXPIRES<br>Customer Code: CUS_g6hccc68dtiliqr<br>Name: Ugochukwu Ojukwu<br>Email: ojukwupaul2@gmail.com</p><div id="permBox">Loading...</div><button class="buy" style="background:#111" onclick="getPerm()">Get My Permanent Account</button><p class="small">If Paystack has not enabled Dedicated NUBAN yet, this will say Not available. Wait for their email reply.</p></div></div>
<script>let cur=0;const slides=document.querySelectorAll('.slide');function show(i){cur=(i+slides.length)%slides.length;slides.forEach(function(s,k){s.classList.toggle('on',k===cur)});}function next(){if(cur===slides.length-1){finish();}else show(cur+1);}function prev(){show(cur-1);}function finish(){document.getElementById('onboard').style.display='none';document.getElementById('loginBox').style.display='block';}setInterval(function(){if(document.getElementById('onboard').style.display!=='none')show(cur+1);},4000);
async function refresh(){try{const h=await fetch('/health');const j=await h.json();document.getElementById('serverStatus').textContent=j.status==='ok'?'Server: Live v73':'Server: Offline';}catch(e){document.getElementById('serverStatus').textContent='Server: Offline';}try{const w=await fetch('/api/wallet');const j=await w.json();if(j.wallet){document.getElementById('walletBal').textContent='₦'+Number(j.wallet.balance).toLocaleString('en-NG',{minimumFractionDigits:2});document.getElementById('hist').innerHTML=j.history.slice(-10).reverse().map(function(x){return '<div>'+x.date+' - '+x.title+' - '+(x.amount>0?'+₦'+x.amount:'-₦'+Math.abs(x.amount))+'</div>';}).join('');}}catch(e){}try{const p=await fetch('/api/paystack/dedicated-account');const j=await p.json();document.getElementById('permBox').innerHTML=j.permanentAccount&&j.permanentAccount.number?'<b>Bank: '+j.permanentAccount.bank+'</b><br><b>Account: '+j.permanentAccount.number+'</b><br>'+j.permanentAccount.name:'No permanent account yet - tap Get My Permanent Account below.';}catch(e){}}
async function buyNow(){const m=document.getElementById('msg');m.textContent='Processing...';const r=await fetch('/api/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:document.getElementById('type').value,network:document.getElementById('network').value,phone:document.getElementById('phone').value.trim(),amount:document.getElementById('amount').value||100})});const j=await r.json();m.textContent=j.success?'OK '+j.message+' Provider: '+(j.provider||''):'FAIL '+(j.message||'');refresh();}
async function getPerm(){const r=await fetch('/api/paystack/dedicated-account',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const j=await r.json();alert(j.message||JSON.stringify(j));refresh();}
function doLogin(){const ph=document.getElementById('loginPhone').value.trim();if(!ph){document.getElementById('loginMsg').textContent='Enter phone number';return;}document.getElementById('loginBox').style.display='none';document.getElementById('buyBox').style.display='block';document.getElementById('phone').value=ph;refresh();}
refresh();</script></body></html>`;
app.get('/health', (req,res)=>res.json({ status:'ok', version:'v73', providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY, hasPaystack: !!PAYSTACK_SEC, permanentAccount }));
app.get('/api/plans', (req,res)=>res.json({ vtpass_data: VTPASS_DATA, providers: providerSettings }));
app.get('/api/wallet', (req,res)=>res.json({ wallet, history: history.slice(-50) }));
app.get('/api/history', (req,res)=>res.json({ history }));
app.get('/api/providers', (req,res)=>res.json({ providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY }));
app.post('/api/providers', (req,res)=>{ const { vtpassEnabled, smeplugEnabled, cheapEnabled } = req.body||{}; if(typeof vtpassEnabled==='boolean') providerSettings.vtpassEnabled=vtpassEnabled; if(typeof smeplugEnabled==='boolean') providerSettings.smeplugEnabled=smeplugEnabled; if(typeof cheapEnabled==='boolean') providerSettings.cheapEnabled=cheapEnabled; res.json({ success:true, providers: providerSettings }); });
app.post('/api/buy', async (req,res)=>{
  const { type, network, phone, amount } = req.body||{};
  if(!phone) return res.json({ success:false, message:'Enter phone number' });
  const amt = Number(amount)||100;
  if(wallet.balance < amt) return res.json({ success:false, message:'Insufficient wallet balance. Top up first.' });
  const attempts = [];
  for(const name of providerSettings.order){
    let result;
    if(name==='VTPass') result = await vtpassBuy(type, network, phone, amt);
    if(name==='SmePlug') result = await smeplugBuy(type, network, phone, amt);
    if(name==='CheapDataSales') result = await cheapBuy(type, network, phone, amt);
    attempts.push({ provider:name, ok: result.ok, reason: result.reason||'' });
    if(result.ok){ wallet.balance -= amt; history.push({ id:'tx'+Date.now(), date: today(), title: network + ' ' + (type==='airtime'?'Airtime N'+amt : 'Data') + ' - ' + name, amount:-amt, kind:'debit', provider:name, ref: result.request_id }); return res.json({ success:true, message: name + ' order successful', request_id: result.request_id, provider:name, wallet, attempts }); }
  }
  return res.json({ success:false, message:'All providers failed - money NOT taken. Try again.', attempts, wallet });
});
app.post('/api/refund', (req,res)=>{ const { ref: r, amount, title } = req.body||{}; const amt = Number(amount)||0; if(!amt) return res.json({ success:false, message:'Enter refund amount' }); wallet.balance += amt; history.push({ id:'refund-'+Date.now(), date: today(), title: title||('Refund - '+r), amount: amt, kind:'credit', provider:'Refund', ref:'REFUND-'+r }); res.json({ success:true, wallet, history: history.slice(-20) }); });
app.post('/api/paystack/dedicated-account', async (req,res)=>{
  if(!PAYSTACK_SEC) return res.json({ success:false, message:'Paystack secret not set in Render Environment.' });
  if(permanentAccount.number) return res.json({ success:true, permanentAccount, message:'Permanent account already assigned' });
  try{ const r=await fetch('https://api.paystack.co/dedicated_account/assign',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+PAYSTACK_SEC},body:JSON.stringify({email: wallet.email, first_name:'Ugochukwu', last_name:'Ojukwu', phone: wallet.phone, preferred_bank:'wema-bank', country:'NG', customer: wallet.customerCode})}); const j=await r.json().catch(()=>({})); if(j.status && j.data && j.data.account_number){ permanentAccount = { number: j.data.account_number, bank: (j.data.bank && j.data.bank.name) || 'Wema Bank', name: j.data.account_name||'Ugochukwu Ojukwu', customerCode: wallet.customerCode, status:'assigned' }; return res.json({ success:true, permanentAccount, message:'Permanent account assigned' }); } return res.json({ success:false, message: j.message||'Paystack did not assign account.', paystack: j }); }catch(e){ return res.json({ success:false, message:String(e) }); }
});
app.get('/api/paystack/dedicated-account', (req,res)=>res.json({ permanentAccount }));
app.post('/api/paystack/dedicated-account/save', (req,res)=>{ const { number, bank, name } = req.body||{}; if(!number || String(number).length!==10) return res.json({ success:false, message:'Enter a valid 10-digit Wema account number' }); permanentAccount = { number: String(number), bank: bank||'Wema Bank', name: name||'Ugochukwu Ojukwu', customerCode: wallet.customerCode, status:'assigned' }; res.json({ success:true, permanentAccount }); });
app.get('/api/paystack/verify/:ref', async (req,res)=>{ const refCode = req.params.ref; if(!PAYSTACK_SEC) return res.json({ success:false, message:'Paystack secret not set' }); if(history.find(h=>h.ref===refCode && h.kind==='credit')) return res.json({ success:false, message:'Already credited', wallet }); try{ const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(refCode),{headers:{'Authorization':'Bearer '+PAYSTACK_SEC}}); const j=await r.json().catch(()=>({})); if(j.status && j.data && j.data.status==='success'){ const amt = Math.round(j.data.amount/100); wallet.balance += amt; history.push({ id:'tx'+Date.now(), date: today(), title:'Wallet Top-up - Paystack', amount: amt, kind:'credit', provider:'Paystack', ref: refCode }); return res.json({ success:true, message:'Payment verified and credited', amount: amt, wallet }); } return res.json({ success:false, message:'Payment not successful yet', paystack: j }); }catch(e){ return res.json({ success:false, message:String(e) }); } });
app.get('/', (req,res)=>res.send(APP_HTML));
app.listen(PORT, ()=>console.log('DATATECH v73 server running on '+PORT));

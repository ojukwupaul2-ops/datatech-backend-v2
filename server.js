// DATATECH VTU v73 - Permanent Wallet + Auto-Switch Server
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
const PAYSTACK_PUB = process.env.PAYSTACK_PUBLIC_KEY || '';
let wallet = { phone: '07044102707', name: 'Ugochukwu Ojukwu', email: 'ojukwupaul2@gmail.com', customerCode: 'CUS_g6hccc68dtiliqr', balance: 500 };
let history = [
  { id: 'tx1796338922688', date: '04/12/2026', title: 'MTN Airtime N100.00', amount: -103, kind: 'debit', provider: 'CheapDataSales', ref: 'AT1796338922690' },
  { id: 'tx1796339469623', date: '04/12/2026', title: 'MTN 500MB Data', amount: -280, kind: 'debit', provider: 'CheapDataSales', ref: 'DT1796339469623' },
  { id: 'refund-DT1796339469623', date: '04/12/2026', title: 'Refund - MTN 500MB Data failed - not delivered', amount: 280, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-DT1796339469623' },
  { id: 'refund-AT1796338922690', date: '04/12/2026', title: 'Refund - MTN Airtime N100 failed - not delivered', amount: 103, kind: 'credit', provider: 'CheapDataSales', ref: 'REFUND-AT1796338922690' },
  { id: 'refund-AT1796342235120', date: '04/12/2026', title: 'Refund - MTN Airtime N100 SmePlug failed - preview, no real API call yet', amount: 103, kind: 'credit', provider: 'SmePlug', ref: 'REFUND-AT1796342235120' },
];
let permanentAccount = { number: '', bank: 'Wema Bank', name: 'Ugochukwu Ojukwu', customerCode: 'CUS_g6hccc68dtiliqr', status: 'not_assigned' };
let providerSettings = { vtpassEnabled: true, smeplugEnabled: true, cheapEnabled: true, order: ['VTPass','SmePlug','CheapDataSales'] };
const VTPASS_DATA = {
  MTN: { serviceID: 'mtn-data', variation: 'mtn-10mb-100', name: 'MTN 10MB - 100', price: 100 },
  AIRTEL: { serviceID: 'airtel-data', variation: 'airt-50', name: 'Airtel 50MB - 100', price: 100 },
  GLO: { serviceID: 'glo-data', variation: 'glo100', name: 'GLO 100MB - 200', price: 200 },
  '9MOBILE': { serviceID: 'etisalat-data', variation: 'eti-100', name: '9mobile 100MB - 100', price: 100 },
};
const VTPASS_AIRTIME = { MTN: 'MTN', AIRTEL: 'AIRTEL', GLO: 'GLO', '9MOBILE': 'ETISALAT' };
function ref(prefix){ return prefix + Date.now() + Math.random().toString(36).slice(2,6).toUpperCase(); }
function today(){ return new Date().toLocaleDateString('en-GB'); }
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
  const endpoint = type==='airtime' ? SMEPLUG_BASE+'/airtime' : SMEPLUG_BASE+'/data';
  try{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+SMEPLUG_KEY},body:JSON.stringify({network, phone, amount, plan: type})});
    const j=await r.json().catch(()=>({}));
    const ok = j.status===true || j.success===true || j.code==='000';
    return { ok, data:j, request_id: j.request_id || ref('SME') };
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
app.get('/health', (req,res)=>res.json({ status:'ok', version:'v73', providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY, hasPaystack: !!PAYSTACK_SEC, permanentAccount }));
app.get('/api/plans', (req,res)=>res.json({ vtpass_data: VTPASS_DATA, providers: providerSettings }));
app.get('/api/wallet', (req,res)=>res.json({ wallet, history: history.slice(-50) }));
app.get('/api/history', (req,res)=>res.json({ history }));
app.get('/api/providers', (req,res)=>res.json({ providers: providerSettings, hasVtpass: !!VTPASS_KEY, hasSmeplug: !!SMEPLUG_KEY, hasCheap: !!CHEAP_KEY }));
app.post('/api/providers', (req,res)=>{
  const { vtpassEnabled, smeplugEnabled, cheapEnabled } = req.body||{};
  if(typeof vtpassEnabled==='boolean') providerSettings.vtpassEnabled=vtpassEnabled;
  if(typeof smeplugEnabled==='boolean') providerSettings.smeplugEnabled=smeplugEnabled;
  if(typeof cheapEnabled==='boolean') providerSettings.cheapEnabled=cheapEnabled;
  res.json({ success:true, providers: providerSettings });
});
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
    if(result.ok){
      wallet.balance -= amt;
      const entry = { id:'tx'+Date.now(), date: today(), title: network + ' ' + (type==='airtime'?'Airtime N'+amt : 'Data') + ' - ' + name, amount:-amt, kind:'debit', provider:name, ref: result.request_id };
      history.push(entry);
      return res.json({ success:true, message: name + ' order successful', request_id: result.request_id, provider:name, wallet, attempts });
    }
  }
  return res.json({ success:false, message:'All providers failed - money NOT taken. Try again.', attempts, wallet });
});
app.post('/api/refund', (req,res)=>{
  const { ref: r, amount, title } = req.body||{};
  const amt = Number(amount)||0;
  if(!amt) return res.json({ success:false, message:'Enter refund amount' });
  wallet.balance += amt;
  history.push({ id:'refund-'+Date.now(), date: today(), title: title||('Refund - '+r), amount: amt, kind:'credit', provider:'Refund', ref:'REFUND-'+r });
  res.json({ success:true, wallet, history: history.slice(-20) });
});
app.post('/api/paystack/dedicated-account', async (req,res)=>{
  if(!PAYSTACK_SEC) return res.json({ success:false, message:'Paystack secret not set in Render Environment. Add PAYSTACK_SECRET_KEY in Render and restart.' });
  if(permanentAccount.number) return res.json({ success:true, permanentAccount, message:'Permanent account already assigned' });
  try{
    const r=await fetch('https://api.paystack.co/dedicated_account/assign',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+PAYSTACK_SEC},body:JSON.stringify({email: wallet.email, first_name:'Ugochukwu', last_name:'Ojukwu', phone: wallet.phone, preferred_bank:'wema-bank', country:'NG', customer: wallet.customerCode})});
    const j=await r.json().catch(()=>({}));
    if(j.status && j.data && j.data.account_number){
      permanentAccount = { number: j.data.account_number, bank: (j.data.bank && j.data.bank.name) || 'Wema Bank', name: j.data.account_name||'Ugochukwu Ojukwu', customerCode: wallet.customerCode, status:'assigned', raw: j.data };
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
app.get('/', (req,res)=>res.send('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH v73</title><style>body{font-family:Arial;padding:20px;background:#f4f6fb}button{width:100%;padding:18px;border:0;border-radius:12px;background:#00c853;color:#fff;font-size:18px;font-weight:900}pre{white-space:pre-wrap;background:#fff;padding:14px;border-radius:12px}</style></head><body><h1>DATATECH VTU v73 - Server Running</h1><p>Providers: VTPass - SmePlug - CheapDataSales. Permanent Wallet + Paystack Dedicated Account.</p><button onclick="go()">Get My Permanent Wema Account</button><pre id="out">Tap the green button above.</pre><p><a href="/health">/health</a> | <a href="/api/wallet">/api/wallet</a></p><script>async function go(){const o=document.getElementById("out");o.textContent="Asking Paystack... wait 10 seconds...";try{const r=await fetch("/api/paystack/dedicated-account",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});const j=await r.json();o.textContent=JSON.stringify(j,null,2);}catch(e){o.textContent="Error: "+e;}}</script></body></html>'));
app.listen(PORT, ()=>console.log('DATATECH v73 server running on '+PORT));

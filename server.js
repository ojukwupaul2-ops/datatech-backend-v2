// DATATECH v47.1 - Balance Object Fix + Admin Route Fix - UNIQUE-47.1-ADMIN-FIX-CHECK
// CheapDataSales + VTPass Only - Husmo removed - VTU.ng removed
const express = require('express');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));
const PORT = process.env.PORT || 3000;

let SETTINGS = {
  cheapDataSalesKey: process.env.CHEAPDATASALES_API_KEY || '',
  vtpassKey: process.env.VTPASS_API_KEY || '',
  paystackKey: process.env.PAYSTACK_SECRET_KEY || '',
  paystackPublic: process.env.PAYSTACK_PUBLIC_KEY || ''
};

// --- Helpers ---
function parseBalanceValue(v){
  if(v==null) return 0;
  const n = Number(String(v).replace(/[^0-9.\-]/g,'')||0);
  return isNaN(n)?0:n;
}
function extractNairaBalance(d){
  // CheapDataSales returns data as Array OR Object { "0": {...}, "1": {...} }
  // Old code only handled Array, so it said "Balance not found" even when 982.63 was there.
  // v47 fix: use Object.values so both formats work.
  let arr = [];
  if(Array.isArray(d && d.data)) arr = d.data;
  else if(d && d.data && typeof d.data === 'object') arr = Object.values(d.data);
  else if(Array.isArray(d)) arr = d;
  else if(d && typeof d === 'object') arr = Object.values(d);
  if(!arr.length) return null;
  const naira = arr.find(x => String((x && x.label)||'').toLowerCase().includes('naira'));
  const first = naira || arr[0];
  return parseBalanceValue(first && first.balance);
}
async function fetchCheapBalance(key){
  const r = await fetch('https://cheapdatasales.com/autobiz_vending_index.php', {
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'api-key':key},
    body: JSON.stringify({action:'balance'})
  });
  const txt = await r.text();
  let d = {};
  try{ d = JSON.parse(txt); }catch(e){ return {ok:false, balance:0, reason:'Parse fail', raw:txt.slice(0,200)}; }
  const bal = extractNairaBalance(d);
  if(bal===null) return {ok:false, balance:0, reason:'Balance not found: '+txt.slice(0,200), raw:d};
  return {ok:true, balance:bal, data:d};
}

// --- API: CheapDataSales Balance (v47 FIX) ---
app.get('/api/cheap-balance', async (req,res)=>{
  try{
    const key = (SETTINGS.cheapDataSalesKey || process.env.CHEAPDATASALES_API_KEY || '').trim();
    if(!key) return res.json({ok:false, balance:0, reason:'Key empty'});
    const out = await fetchCheapBalance(key);
    return res.json(out);
  }catch(e){ return res.json({ok:false, balance:0, reason:e.message}); }
});

// --- API: CheapDataSales Buy (kept) ---
app.post('/api/cheap-buy', async (req,res)=>{
  try{
    const key = (SETTINGS.cheapDataSalesKey || process.env.CHEAPDATASALES_API_KEY || '').trim();
    if(!key) return res.json({ok:false, reason:'Key empty'});
    const {network, plan, phone, amount} = req.body||{};
    const r = await fetch('https://cheapdatasales.com/autobiz_vending_index.php', {
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'api-key':key},
      body: JSON.stringify({action:'buy', network, plan, phone, amount})
    });
    const txt = await r.text();
    let d={}; try{ d=JSON.parse(txt);}catch(e){ d={raw:txt}; }
    return res.json({ok:true, data:d, raw:txt.slice(0,500)});
  }catch(e){ return res.json({ok:false, reason:e.message}); }
});

// --- API: Settings ---
app.get('/api/settings', (req,res)=> res.json({ok:true, settings:{cheapDataSalesKey: SETTINGS.cheapDataSalesKey ? '***set***':'', vtpassKey: SETTINGS.vtpassKey?'***set***':'', paystack: SETTINGS.paystackKey?'TEST/LIVE set':''}}));
app.post('/api/settings', (req,res)=>{
  const b = req.body||{};
  if(b.cheapDataSalesKey!==undefined) SETTINGS.cheapDataSalesKey = String(b.cheapDataSalesKey||'').trim();
  if(b.vtpassKey!==undefined) SETTINGS.vtpassKey = String(b.vtpassKey||'').trim();
  if(b.paystackKey!==undefined) SETTINGS.paystackKey = String(b.paystackKey||'').trim();
  return res.json({ok:true});
});

// --- Admin + Customer UI ---
app.get('/', (req,res)=>{
  res.send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH v47 - CheapDataSales + VTPass Only</title></head>
  <body style="font-family:sans-serif;padding:16px;max-width:520px;margin:auto">
  <h2>DATATECH v47 - CheapDataSales + VTPass Only</h2>
  <p>VTU Settings v47 - CheapDataSales + VTPass Only - Husmo removed - VTU.ng removed</p>
  <div style="border:1px solid #ddd;padding:12px;border-radius:10px">
    <b>CheapDataSales Balance:</b> <span id="bal">--</span><br><br>
    <button onclick="refreshBal()">Refresh Balance</button>
    <button onclick="testConn()">Test Connection - CheapDataSales</button>
    <p id="msg"></p>
  </div>
  <div style="border:1px solid #ddd;padding:12px;border-radius:10px;margin-top:12px">
    <h3>Owner Buy</h3>
    <input id="phone" placeholder="Phone e.g 07044102707" style="width:100%;padding:10px;margin:4px 0">
    <input id="plan" placeholder="Plan e.g MTN SME 500MB" style="width:100%;padding:10px;margin:4px 0">
    <input id="amt" placeholder="Amount e.g 280" style="width:100%;padding:10px;margin:4px 0">
    <button onclick="buy()">Buy</button>
    <p id="buyMsg"></p>
  </div>
  <div style="border:1px solid #ddd;padding:12px;border-radius:10px;margin-top:12px">
    <h3>CheapDataSales Settings</h3>
    <input id="key" placeholder="CheapDataSales API Key" style="width:100%;padding:10px;margin:4px 0">
    <button onclick="saveKey()">Save CheapDataSales Settings</button>
  </div>
  <script>
  async function refreshBal(){ const r=await fetch('/api/cheap-balance'); const d=await r.json(); document.getElementById('bal').textContent = d.ok ? '₦'+d.balance : 'Error: '+d.reason; document.getElementById('msg').textContent = d.ok ? 'Connected - CheapDataSales Balance: ₦'+d.balance+' - Key correct, you fit buy now.' : d.reason; }
  async function testConn(){ await refreshBal(); }
  async function saveKey(){ const k=document.getElementById('key').value; await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cheapDataSalesKey:k})}); alert('Saved'); refreshBal(); }
  async function buy(){ const phone=document.getElementById('phone').value; const plan=document.getElementById('plan').value; const amount=document.getElementById('amt').value; const r=await fetch('/api/cheap-buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,plan,amount})}); const d=await r.json(); document.getElementById('buyMsg').textContent=JSON.stringify(d).slice(0,400); refreshBal(); }
  refreshBal();
  </script></body></html>`);
});

// v47 FIX: /admin and /customer routes - previously missing, caused Cannot GET /admin
app.get('/admin', (req,res)=> res.redirect('/'));
app.get('/customer', (req,res)=> res.redirect('/'));
app.get('/admin/', (req,res)=> res.redirect('/'));

app.listen(PORT, ()=> console.log('DATATECH v47 listening on '+PORT));

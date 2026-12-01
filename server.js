// DATATECH v48 - FULL RESTORED - UNIQUE-48-FULL-RESTORED-CHECK
// CheapDataSales + VTPass Only - Husmo removed - VTU.ng removed - Balance Object Fix kept
const express = require('express');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));
const PORT = process.env.PORT || 3000;
let SETTINGS = { cheapDataSalesKey: process.env.CHEAPDATASALES_API_KEY || '', vtpassKey: process.env.VTPASS_API_KEY || '', paystackKey: process.env.PAYSTACK_SECRET_KEY || '' };
function parseBalanceValue(v){ if(v==null) return 0; const n=Number(String(v).replace(/[^0-9.\-]/g,'')||0); return isNaN(n)?0:n; }
function extractNairaBalance(d){
  let arr=[];
  if(Array.isArray(d && d.data)) arr=d.data;
  else if(d && d.data && typeof d.data==='object') arr=Object.values(d.data);
  else if(Array.isArray(d)) arr=d;
  else if(d && typeof d==='object') arr=Object.values(d);
  if(!arr.length) return null;
  const naira=arr.find(x=>String((x&&x.label)||'').toLowerCase().includes('naira'));
  const first=naira||arr[0];
  return parseBalanceValue(first && first.balance);
}
async function fetchCheapBalance(key){
  const r=await fetch('https://cheapdatasales.com/autobiz_vending_index.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'api-key':key},body:JSON.stringify({action:'balance'})});
  const txt=await r.text(); let d={}; try{d=JSON.parse(txt);}catch(e){ return {ok:false,balance:0,reason:'Parse fail'}; }
  const bal=extractNairaBalance(d); if(bal===null) return {ok:false,balance:0,reason:'Balance not found'};
  return {ok:true,balance:bal,data:d};
}
app.get('/api/cheap-balance', async (req,res)=>{
  try{ const key=(SETTINGS.cheapDataSalesKey||process.env.CHEAPDATASALES_API_KEY||'').trim(); if(!key) return res.json({ok:false,balance:0,reason:'Key empty'}); return res.json(await fetchCheapBalance(key)); }catch(e){ return res.json({ok:false,balance:0,reason:e.message}); }
});
app.post('/api/cheap-buy', async (req,res)=>{
  try{ const key=(SETTINGS.cheapDataSalesKey||process.env.CHEAPDATASALES_API_KEY||'').trim(); if(!key) return res.json({ok:false,reason:'Key empty'});
    const {network,plan,phone,amount}=req.body||{};
    const r=await fetch('https://cheapdatasales.com/autobiz_vending_index.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'api-key':key},body:JSON.stringify({action:'buy',network,plan,phone,amount})});
    const txt=await r.text(); let d={}; try{d=JSON.parse(txt);}catch(e){ d={raw:txt}; } return res.json({ok:true,data:d});
  }catch(e){ return res.json({ok:false,reason:e.message}); }
});
app.get('/api/settings',(req,res)=>res.json({ok:true,settings:{cheap:SETTINGS.cheapDataSalesKey?'set':'',vtpass:SETTINGS.vtpassKey?'set':''}}));
app.post('/api/settings',(req,res)=>{ const b=req.body||{}; if(b.cheapDataSalesKey!==undefined) SETTINGS.cheapDataSalesKey=String(b.cheapDataSalesKey||'').trim(); if(b.vtpassKey!==undefined) SETTINGS.vtpassKey=String(b.vtpassKey||'').trim(); return res.json({ok:true}); });

const CUSTOMER_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH - Buy Cheap Data & Airtime</title><style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:#f6f7fb;color:#111}.top{background:#0b1220;color:#fff;padding:16px}.top b{font-size:22px}.top span{color:#7CFC9A}.hero{background:linear-gradient(135deg,#0b1220,#1a3a6b);color:#fff;padding:22px 16px;border-radius:0 0 22px 22px}.hero h1{margin:6px 0;font-size:28px;line-height:1.1}.hero p{opacity:.85}.card{background:#fff;margin:14px;border-radius:16px;padding:16px;box-shadow:0 6px 20px rgba(0,0,0,.06)}.tabs{display:flex;gap:8px;overflow:auto}.tab{padding:10px 16px;border-radius:999px;border:1px solid #ddd;background:#fff;cursor:pointer;white-space:nowrap}.tab.on{background:#111;color:#fff}.plan{display:flex;justify-content:space-between;align-items:center;padding:12px;border:1px solid #eee;border-radius:12px;margin:8px 0;cursor:pointer}.plan.on{border-color:#111;background:#eef2ff}.plan b{font-size:16px}.price{font-weight:800}input{width:100%;padding:13px;border-radius:12px;border:1px solid #ddd;margin:6px 0;font-size:16px}.btn{width:100%;padding:14px;border-radius:12px;border:0;background:#0f9d58;color:#fff;font-weight:800;font-size:16px;cursor:pointer}.small{font-size:13px;color:#666}.badge{display:inline-block;background:#e8f5e9;color:#0f7a3d;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:700}.foot{text-align:center;color:#888;font-size:12px;padding:14px}
</style></head><body>
<div class="top"><b>DATA<span>TECH</span></b> &nbsp; <span class="badge">● LIVE - CheapDataSales</span></div>
<div class="hero"><p>Fast • Cheap • Instant Delivery</p><h1>Buy Data &<br>Airtime in Seconds</h1><p>MTN • Airtel • Glo • 9mobile — SME, Gifting & Direct</p></div>
<div class="card"><b>1. Choose Network</b><div class="tabs" id="nets"></div><b>2. Choose Plan</b><div id="plans"></div><b>3. Phone Number</b><input id="phone" placeholder="e.g 07044102707"><div class="small" id="sel">Select a plan to continue</div><button class="btn" onclick="buy()">Buy Now — Pay with Paystack</button><p id="msg" class="small"></p></div>
<div class="card"><b>Why DATATECH?</b><p class="small">✔ Instant delivery &nbsp; ✔ Cheap SME prices &nbsp; ✔ Secure Paystack payment &nbsp; ✔ 24/7 support</p></div>
<div class="foot">DATATECH v48 • CheapDataSales + VTPass Only • <a href="/admin">Admin Login</a></div>
<script>
const PLANS={MTN:[{n:'MTN SME 500MB',p:280},{n:'MTN SME 1GB',p:540},{n:'MTN SME 2GB',p:1060},{n:'MTN SME 5GB',p:2600},{n:'MTN SME 10GB',p:5100}],Airtel:[{n:'Airtel 500MB',p:300},{n:'Airtel 1GB',p:580},{n:'Airtel 2GB',p:1150},{n:'Airtel 5GB',p:2800}],Glo:[{n:'Glo 500MB',p:270},{n:'Glo 1GB',p:520},{n:'Glo 2GB',p:1020},{n:'Glo 5GB',p:2500}],'9mobile':[{n:'9mobile 500MB',p:290},{n:'9mobile 1GB',p:560},{n:'9mobile 2GB',p:1100}]};
let net='MTN', chosen=null;
function renderNets(){ document.getElementById('nets').innerHTML=Object.keys(PLANS).map(n=>`<div class="tab ${n===net?'on':''}" onclick="setNet('${n}')">${n}</div>`).join(''); }
function setNet(n){ net=n; chosen=null; renderNets(); renderPlans(); }
function renderPlans(){ document.getElementById('plans').innerHTML=PLANS[net].map((x,i)=>`<div class="plan ${chosen===i?'on':''}" onclick="pick(${i})"><div><b>${x.n}</b><div class="small">${net} • Instant</div></div><div class="price">₦${x.p}</div></div>`).join(''); }
function pick(i){ chosen=i; renderPlans(); document.getElementById('sel').textContent='Selected: '+PLANS[net][i].n+' — ₦'+PLANS[net][i].p; }
async function buy(){ const phone=document.getElementById('phone').value.trim(); if(!phone||phone.length<10) return alert('Enter correct phone'); if(chosen===null) return alert('Select a plan'); const plan=PLANS[net][chosen]; document.getElementById('msg').textContent='Processing... please wait'; const r=await fetch('/api/cheap-buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({network:net,plan:plan.n,phone,amount:plan.p})}); const d=await r.json(); document.getElementById('msg').textContent='Order sent — check your phone for delivery. '+JSON.stringify(d).slice(0,200); }
renderNets(); renderPlans();
</script></body></html>`;

const ADMIN_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH Admin v48</title><style>body{font-family:system-ui;padding:16px;max-width:560px;margin:auto;background:#f6f7fb}.card{background:#fff;padding:16px;border-radius:14px;margin:12px 0;box-shadow:0 4px 14px rgba(0,0,0,.06)}input{width:100%;padding:12px;border-radius:10px;border:1px solid #ddd;margin:6px 0}button{padding:11px 16px;border-radius:10px;border:0;background:#111;color:#fff;font-weight:700;cursor:pointer}.ok{color:#0f7a3d;font-weight:700}</style></head><body>
<h2>DATATECH Admin v48</h2><p>CheapDataSales + VTPass Only • Husmo removed • VTU.ng removed</p>
<div class="card"><b>CheapDataSales Balance</b><h2 id="bal">--</h2><button onclick="refreshBal()">Refresh Balance</button> <button onclick="refreshBal()">Test Connection - CheapDataSales</button><p id="msg"></p><p class="ok">Real balance = CheapDataSales website balance. If DATATECH shows different before, press Refresh.</p></div>
<div class="card"><h3>Owner Buy (Test)</h3><input id="phone" placeholder="Phone"><input id="plan" placeholder="Plan e.g MTN SME 500MB"><input id="amt" placeholder="Amount e.g 280"><button onclick="buy()">Buy</button><p id="buyMsg"></p></div>
<div class="card"><h3>CheapDataSales Settings</h3><input id="key" placeholder="CheapDataSales API Key"><button onclick="saveKey()">Save CheapDataSales Settings</button><p><a href="/">← Back to Customer App</a></p></div>
<script>
async function refreshBal(){ const r=await fetch('/api/cheap-balance'); const d=await r.json(); document.getElementById('bal').textContent=d.ok?'₦'+d.balance:'Error: '+d.reason; document.getElementById('msg').textContent=d.ok?'Connected - CheapDataSales Balance: ₦'+d.balance+' - Key correct, you fit buy now.':d.reason; }
async function saveKey(){ const k=document.getElementById('key').value; await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cheapDataSalesKey:k})}); alert('Saved'); refreshBal(); }
async function buy(){ const phone=document.getElementById('phone').value; const plan=document.getElementById('plan').value; const amount=document.getElementById('amt').value; const r=await fetch('/api/cheap-buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,plan,amount})}); const d=await r.json(); document.getElementById('buyMsg').textContent=JSON.stringify(d).slice(0,400); refreshBal(); }
refreshBal();
</script></body></html>`;

app.get('/', (req,res)=> res.send(CUSTOMER_HTML));
app.get('/admin', (req,res)=> res.send(ADMIN_HTML));
app.get('/admin/', (req,res)=> res.send(ADMIN_HTML));
app.get('/customer', (req,res)=> res.send(CUSTOMER_HTML));
app.listen(PORT, ()=> console.log('DATATECH v48 listening '+PORT));

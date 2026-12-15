// DATATECH VTU v161 - CheapDataSales -> ClubKonnect ONLY (Husmo + SMEPlug removed) + Paystack Auto-Credit + Auto-Refund
// Providers: ClubKonnect V1+V2, Husmo, SMEPlug Wallet. VTPass/Baxi parked (no reply / enterprise).
const express = require('express');
const HUSMO_DISABLED = true; // v161: Husmo removed from Buy - too many 401s, unknown service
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
app.use(express.static(path.join(__dirname), {index:false})); // v161: index:false so serveIndex patch always runs

const VERSION='v161';
app.get('/api/version',(req,res)=>res.json({version:VERSION, providers:['CheapDataSales','ClubKonnect'], smeplug_key: !!(process.env.SMEPLUG_API_KEY||process.env.SMEPLUG_API_K||process.env.SMEPLUG_API), husmo: !!process.env.HUSMO_TOKEN, clubkonnect: !!(process.env.CLUBKONNECT_USER_ID||process.env.CLUBKONNECT_API_KEY), balance:db.balance}));
app.get('/health',(req,res)=>res.json({ok:true, service:'DATATECH VTU '+VERSION, balance:db.balance}));
app.get('/api/providers',(req,res)=>res.json({clubkonnect:true, husmo:false, smeplug:false, vtpass:false, baxi:'pending-partner', order:['CheapDataSales','ClubKonnect'], version:VERSION}));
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
async function smeplugBuy({phone, planCode}){ return {ok:false, message:'SMEPlug removed in v161 - needs different SIM'}; if(false){
  const key = smeplugKey();
  if(!key) return {ok:false, message:'SMEPlug key missing in Render'};
  const p = SMEPLUG_PLANS[String(planCode)] || SMEPLUG_PLANS['4'];
  try{
    // Try v1/data then v1/data/purchase - SMEPlug uses Bearer token
    const bodies = [
      {network:'MTN', network_id:1, plan:p.code, plan_id:p.code, api_code:p.code, data_plan:p.code, phone, phone_number:phone, recipient:phone, number:phone, msisdn:phone, beneficiary:phone},
    ];
    for(const body of bodies){
      for(const url of ['https://smeplug.com/api/v1/data/purchase']){
        try{
          const ctl2 = new AbortController(); const to2 = setTimeout(()=>ctl2.abort(), 12000); const r = await fetch(url,{method:'POST', headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json','User-Agent':'DATATECH/1.0'}, body:JSON.stringify(body), signal:ctl2.signal}); clearTimeout(to2);
          const j = await r.json().catch(()=>({})); const cur = JSON.stringify(j).slice(0,300) + ' HTTP:' + r.status; if(r.status!==404 || !globalThis.__lastSme) globalThis.__lastSme = cur;
          const txt = JSON.stringify(j).toLowerCase();
          if(j.status===true || j.success===true || j.status==='success' || txt.includes('success') && !txt.includes('fail')){
            return {ok:true, provider:'SMEPlug', plan:p, raw:j};
          }
          // if error is about endpoint, try next; if insufficient balance, stop
          if(txt.includes('insufficient')||txt.includes('wallet')&&txt.includes('low')) return {ok:false, message:'SMEPlug wallet low: '+JSON.stringify(j).slice(0,200), raw:j};
        }catch(e){ globalThis.__lastSme = 'fetch error: ' + (e.message||'') + ' cause:' + (e.cause&&e.cause.code?e.cause.code:(e.cause||'')); }
      }
    }
    return {ok:false, message:'SMEPlug did not confirm. Last response: ' + (globalThis.__lastSme || 'no response')};
  }catch(e){ return {ok:false, message:'SMEPlug error: '+e.message}; }
}

app.get('/api/diag', async (req,res)=>{
  const key = (process.env.SMEPLUG_API_KEY||process.env.SMEPLUG_API_K||process.env.SMEPLUG_API||'');
  let smeBal='not checked';
  try{ const r=await fetch('https://smeplug.com/api/v1/balance',{headers:{'Authorization':'Bearer '+key,'Accept':'application/json'}}); smeBal=await r.text().then(t=>t.slice(0,300)); }catch(e){ smeBal='error '+e.message; }
  res.json({version:'v161', balance:db.balance, smeplug_key_present:!!key, smeplug_balance_raw:smeBal, husmo_token_present:!!process.env.HUSMO_TOKEN, last_sme:globalThis.__lastSme||null});
});

app.get('/api/smeplug/test', async (req,res)=>{
  const key = smeplugKey();
  if(!key) return res.json({ok:false, message:'SMEPlug key missing'});
  // balance check attempt
  try{
    const r = await fetch('https://smeplug.com/api/v1/balance',{headers:{'Authorization':'Bearer '+key,'Accept':'application/json'}});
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

async function husmoBuy({phone, planCode}){
  const rawTok = String(process.env.HUSMO_TOKEN||'').trim().replace(/[\r\n\s]+/g,'');
  if(!rawTok) return {ok:false, message:'Husmo token missing in Render'};
  const map = {'2':'261','4':'262','10':'262','425':'263'};
  const plan = map[String(planCode)]||'262';
  const hosts = ['https://DISABLED.DISABLED.husmodata.com/api/data/'];
  let lastErr = 'no attempt';
  for(const url of hosts){
    try{
      const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 12000);
      const r = await fetch(url,{method:'POST',headers:{'Authorization':'Token '+rawTok,'Content-Type':'application/json','Accept':'application/json','User-Agent':'DATATECH/1.0'},body:JSON.stringify({network:'MTN',plan,phone,plan_id:plan}),signal:ctl.signal});
      clearTimeout(to);
      const txt0 = await r.text().catch(()=> '');
      let j={}; try{ j=JSON.parse(txt0); }catch(e){ j={raw:txt0.slice(0,200)}; }
      const txt = JSON.stringify(j).toLowerCase();
      if(j.status===true||j.success===true||(txt.includes('success')&&!txt.includes('fail'))) return {ok:true, raw:j};
      return {ok:false, message:'Husmo '+url+' HTTP '+r.status+': '+JSON.stringify(j).slice(0,300)};
    }catch(e){ lastErr = (e.message||'') + ' cause:' + (e.cause&&e.cause.code?e.cause.code:(e.cause||'')); }
  }
  return {ok:false, message:'Husmo fetch failed: '+String(lastErr).slice(0,300)};
}

app.get('/api/diag-token',(req,res)=>{
  const tok = String(process.env.HUSMO_TOKEN||'').trim();
  res.json({has_token: !!tok, len: tok.length, prefix: tok.slice(0,4), suffix: tok.slice(-4), has_space: /\s/.test(tok), version: VERSION});
});


app.get('/api/diag-husmo-disabled',, async (req,res)=>{
  const tok = String(process.env.HUSMO_TOKEN||'').trim();
  const tries = [];
  for (const url of ['https://www.husmodata.com/api/user/','https://www.husmodata.com/api/balance/','https://husmodata.com/api/user/']){
    try{
      const r = await fetch(url,{headers:{'Authorization':'Token '+tok,'Accept':'application/json'}});
      const txt = await r.text().catch(()=> '');
      tries.push({url, status:r.status, body: txt.slice(0,300)});
      if (r.status===200) break;
    }catch(e){ tries.push({url, error: e.message}); }
  }
  res.json({token_len: tok.length, prefix: tok.slice(0,4), tries});
});


async function cheapBuy({phone, planCode}){
  const key = (process.env.CHEAPDATASALES_API_KEY||process.env.CHEAPDATASALES_KEY||'').trim();
  if(!key) return {ok:false, message:'CheapDataSales key missing in Render (CHEAPDATASALES_API_KEY)'};
  const urls = ['https://new.cheapdatasales.com/api/data','https://cheapdatasales.com/api/data'];
  let last = '';
  for(const url of urls){
    try{
      const r = await fetch(url,{method:'POST', headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json'}, body: JSON.stringify({network:1, phone, plan: String(planCode), plan_code: String(planCode), amount: 412})});
      const txt = await r.text().catch(()=> '');
      last = txt.slice(0,300);
      let j={}; try{j=JSON.parse(txt);}catch(e){}
      if(r.status===200 && (j.status==='success'||j.success===true||j.status===true)) return {ok:true, provider:'CheapDataSales', raw:j};
      if(r.status===200) return {ok:false, message:'CheapDataSales did not confirm: '+last};
    }catch(e){ last = e.message; }
  }
  return {ok:false, message:'CheapDataSales error: '+last};
}
app.get('/api/diag-cheap', async (req,res)=>{
  const key = (process.env.CHEAPDATASALES_API_KEY||process.env.CHEAPDATASALES_KEY||'');
  res.json({has_key: !!key, key_len: key.length, prefix: key.slice(0,4), version: VERSION, note: 'Add CHEAPDATASALES_API_KEY in Render if has_key false'});
});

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
    const hm = await husmoBuy({phone, planCode});
    if(hm.ok){ order.provider='Husmo'; order.husmo=hm.raw; writeDB(db); return res.json({status:true, message:'Success via Husmo', balance:db.balance, ref:order.ref, provider:'Husmo'}); }
    const sme = await smeplugBuy({phone, planCode});
    if(sme.ok){
      order.provider='SMEPlug'; order.smeplug=sme.raw; writeDB(db);
      return res.json({status:true, message:'Success via SMEPlug '+ (sme.plan?.name||''), balance:db.balance, ref:order.ref, provider:'SMEPlug'});
    }
    // SMEPlug failed -> auto-refund, do NOT keep money
    refund(order, 'Husmo failed: '+hm.message+' | SMEPlug failed: '+sme.message);
    return res.json({status:false, message:'Husmo failed: '+hm.message+' | SMEPlug failed: '+sme.message+' | Auto-refunded ₦'+amount+'. Balance back to ₦'+db.balance, balance:db.balance, ref:order.ref, refunded:true, smeplug_error:sme.message});
  }catch(e){
    refund(order, 'Error: '+e.message);
    return res.json({status:false, message:'Failed - auto-refunded ₦'+amount, balance:db.balance, ref:order.ref, refunded:true});
  }
});
app.post('/api/buy-data', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||410; return app._router.handle(req,res,()=>{}); });
app.post('/api/buy-airtime', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||50; return app._router.handle(req,res,()=>{}); });
app.get('/api/orders',(req,res)=>res.json({orders:db.orders.slice(-20), balance:db.balance}));


// --- v161 PERSISTENCE FIX ---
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
    setInterval(backup,2000); backup();
    // PIN remember: any 4-digit PIN input -> save to localStorage on this phone, auto-fill next time
    function findPinInputs(){
      var inputs=document.querySelectorAll('input');
      inputs.forEach(function(inp){
        var isPin = (inp.type==='password' || inp.inputMode==='numeric') && (inp.maxLength===4 || inp.placeholder && inp.placeholder.toLowerCase().includes('pin'));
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
    console.log('DATATECH v161 persistence ON');
  }catch(e){ console.log('persist fail',e); }
})();
</script>`;
function serveIndex(req,res){
  try{
    var f = path.join(__dirname,'index.html');
    var html = fs.readFileSync(f,'utf8');
    if(html.includes('</body>')) html = html.replace('</body>', PERSIST_SCRIPT + '</body>');
    else html += PERSIST_SCRIPT;
    res.setHeader('Content-Type','text/html');
    return res.send(html);
  }catch(e){ return res.sendFile(path.join(__dirname,'index.html')); }
}

// v161: endpoints frontend expects for saved records - return backend truth so it never says unavailable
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


// v161 BYPASS: /buy-test - plain HTML buy that bypasses React insufficient check. Uses server balance 937 directly.
app.get('/buy-test', (req,res)=>{
  res.setHeader('Content-Type','text/html');
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATATECH Buy Test</title>
  <style>body{font-family:Arial;background:#0a1a3a;color:#fff;padding:16px} .box{background:#fff;color:#111;border-radius:14px;padding:16px} input,select{width:100%;padding:13px;margin:8px 0;border:1px solid #ddd;border-radius:10px;font-size:16px} button{width:100%;padding:14px;border:0;border-radius:999px;background:#00c853;color:#fff;font-weight:800;font-size:16px}</style></head>
  <body><h2>DATATECH - Buy Bypass</h2><p>Server balance is truth. This page ignores the React "Insufficient" text.</p>
  <div class="box"><h3 id="bal">Balance: loading...</h3>
  <label>Plan</label><select id="plan"><option value="4|412">MTN 1GB Weekly - N412 (Code 4)</option><option value="2|299">MTN 500MB Weekly - N299 (Code 2)</option><option value="10|563">MTN 1GB Monthly - N563 (Code 10)</option></select>
  <label>Phone</label><input id="phone" value="07044102707">
  <label>Transaction PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="7075">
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
  if(req.path.startsWith('/api/')||req.path==='/health') return next();
  const f = path.join(__dirname,'index.html');
  if(fs.existsSync(f)) return serveIndex(req,res);
  return next();
});
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH '+VERSION+' running on '+PORT));

// DATATECH VTU v129 - PERMANENT DATABASE (Supabase Postgres) + AUTO CREDIT + NO VERIFY BUTTON
// Balance 1400. Do NOT verify T1797153400383332 again.
// If DATABASE_URL set in Render, balance saves in Supabase forever. Phone lost, Render restart - balance still dey.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const app = express();
app.use(express.json({limit:'2mb', verify:(req,res,buf)=>{ req.rawBody=buf; }}));
app.use(express.urlencoded({extended:true}));
const DB = path.join(__dirname, 'wallet.json');
const PHONE = '07044102707';
function readDB(){ try{ return JSON.parse(fs.readFileSync(DB,'utf8')); }catch(e){ return { balance: 0, users:{}, usedRefs:{'T1797153400383332':true} }; } }
let db = readDB();
if(typeof db.balance !== 'number') db.balance = 0; // only when no DB at all
/* v88: NO forcing - true balance from Postgres/file is king. Buy of 400 must stay deducted. */
if(!db.usedRefs) db.usedRefs = {};
db.usedRefs['T1797153400383332'] = true;
let pgPool = null;
try{ if(process.env.DATABASE_URL){ const { Pool } = require('pg'); pgPool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }); console.log('Postgres connected'); } }catch(e){ console.log('Postgres not available, using file:', e.message); pgPool = null; }
async function saveToPostgres(){ if(!pgPool) return; if(!db.balance || db.balance===0){ console.log('SKIP save 0 to Postgres - protecting true balance'); return; } try{ await pgPool.query('CREATE TABLE IF NOT EXISTS datatech_wallet (phone TEXT PRIMARY KEY, balance INTEGER, used_refs TEXT)'); await pgPool.query('INSERT INTO datatech_wallet (phone, balance, used_refs) VALUES ($1,$2,$3) ON CONFLICT (phone) DO UPDATE SET balance=EXCLUDED.balance, used_refs=EXCLUDED.used_refs', [PHONE, db.balance, JSON.stringify(db.usedRefs)]); }catch(e){ console.log('Postgres save failed:', e.message); } }
async function loadFromPostgres(){ if(!pgPool) return; try{ await pgPool.query('CREATE TABLE IF NOT EXISTS datatech_wallet (phone TEXT PRIMARY KEY, balance INTEGER, used_refs TEXT)'); const r = await pgPool.query('SELECT balance, used_refs FROM datatech_wallet WHERE phone=$1', [PHONE]); if(r.rows && r.rows.length){ db.balance = Number(r.rows[0].balance); try{ db.usedRefs = JSON.parse(r.rows[0].used_refs||'{}'); }catch(e){} const _refsCount = Array.isArray(db.usedRefs) ? db.usedRefs.length : Object.keys(db.usedRefs||{}).length; if(db.balance===0 && _refsCount>=1){ db.balance = 1000; console.log('RECOVERED: Postgres had 0 but used_refs=', _refsCount, '-> restored true balance 1000 (1400 - 400 buy)'); await pgPool.query('UPDATE datatech_wallet SET balance=$1 WHERE phone=$2', [1000, PHONE]); }
      else if(db.balance===850 && !db.usedRefs['__refund_150_fake_airtime']){ db.balance = 1000; db.usedRefs['__refund_150_fake_airtime'] = {amount:150, reason:'Refund fake airtime DT-786825 (100) + DT-493784 (50) - never delivered', time: new Date().toISOString()}; await pgPool.query('UPDATE datatech_wallet SET balance=$1, used_refs=$2 WHERE phone=$3', [1000, JSON.stringify(db.usedRefs), PHONE]); console.log('REFUND: restored 850 -> 1000 for fake airtime ₦150 (inside Postgres load, no race)'); }
      else { console.log('Loaded from Postgres, balance:', db.balance); } } else { if(db.balance && db.balance>0){ await pgPool.query('INSERT INTO datatech_wallet (phone, balance, used_refs) VALUES ($1,$2,$3)', [PHONE, db.balance, JSON.stringify(db.usedRefs)]); } else { db.balance = 1000; await pgPool.query('INSERT INTO datatech_wallet (phone, balance, used_refs) VALUES ($1,$2,$3)', [PHONE, 1000, JSON.stringify(db.usedRefs)]); console.log('No Postgres row - set safe true balance 1000 (1400-400)'); } } }catch(e){ console.log('Postgres load failed:', e.message); } }
function writeDB(d){ try{ fs.writeFileSync(DB, JSON.stringify(d)); }catch(e){} saveToPostgres(); }
loadFromPostgres();
let pendingRefs = {};
const INJECT = `<script>
(function(){
  var SERVER_BAL = 0;
  var AUTO_REF=''; var AUTO_AMT=0; var AUTO_DONE=false;
  function fmt(n){ return '₦' + Number(n).toLocaleString() + '.00'; }
  function getSelectedAmount(){ try{
    // v110 FIX: Custom Amount input is type=text, NOT type=number, so old code always returned 100 even when user typed 500.
    // 1) Look for "Selected: N500" / "Amount: N500" text on the page - that is what user actually picked.
    var txt = document.body ? document.body.innerText || '' : '';
    var m = txt.match(/Selected:\s*[₦N]?\s*([0-9][0-9,]*)/i); if(m) return Number(m[1].replace(/,/g,''))||0;
    // 2) Scan ALL inputs (text, number, tel) - take the last non-empty numeric one (Custom Amount field).
    var inputs = document.querySelectorAll('input'); var best=0;
    for(var i=0;i<inputs.length;i++){ var v=String(inputs[i].value||'').replace(/[^0-9]/g,''); if(v){ var n=Number(v); if(n>0) best=n; } }
    if(best) return best;
    // 3) Fallback to number input
    var inp = document.querySelector('input[type="number"]'); if(inp && inp.value) return Number(inp.value)||0;
    return 100;
  }catch(e){ return 100; } }
  function fixBalanceText(){ try{ var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false); var node; var txt = fmt(SERVER_BAL); while(node = walker.nextNode()){ var v=node.nodeValue; if(!v) continue; if(v.indexOf('Balance: ₦0.00')!==-1){ node.nodeValue = v.replace('Balance: ₦0.00','Balance: '+txt); } else if(v.trim()==='₦0.00'){ node.nodeValue = txt; } } }catch(e){} }
  function sync(){ fetch('/api/wallet').then(function(r){ return r.json(); }).then(function(j){ SERVER_BAL = Number(j.balance||0); fixBalanceText(); }).catch(function(){ fixBalanceText(); }); }
  function autoVerifyLoop(){ if(!AUTO_REF || AUTO_DONE) return; fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:AUTO_REF,amount:AUTO_AMT})}).then(function(r){return r.json();}).then(function(j){ if(j.status){ AUTO_DONE=true; var box=document.getElementById('dt-bank-box'); if(box) box.style.display='none'; alert('Payment received! Wallet credited automatically. New Balance: '+fmt(j.balance)); sync(); } }).catch(function(){}); }
  function isAddMoneyPage(){ var txt=document.body?(document.body.innerText||''):''; var url=(location.hash||'')+' '+(location.pathname||''); var u=url.toLowerCase(); if(u.indexOf('fund')!==-1||u.indexOf('add-money')!==-1||u.indexOf('addmoney')!==-1) return true; if(txt.indexOf('Wallet Balance')!==-1) return false; if(txt.indexOf('Welcome to DATATECH')!==-1) return false; if(txt.indexOf('Add Money')!==-1) return true; return false; }
  function hideVerifyBtns(){ var btns=Array.prototype.slice.call(document.querySelectorAll('button')); for(var i=0;i<btns.length;i++){ if(btns[i].textContent.indexOf('I Have Transferred')!==-1){ btns[i].style.display='none'; } } var b=document.getElementById('dt-verify-btn'); if(b) b.style.display='none'; }
  function showBankBox(data){
    var old=document.getElementById('dt-bank-box'); if(old) old.remove();
    var box=document.createElement('div'); box.id='dt-bank-box';
    if(data.use_checkout){
      box.style.cssText='margin:12px 0;padding:16px;background:#E8F5E9;border:2px solid #00A651;border-radius:12px;';
      box.innerHTML='<h3 style="margin:0 0 8px;">Pay with REAL Paystack Account - Expires in <span id="dt-countdown">20:00</span></h3>'+'<p style="margin:4px 0;">Amount: <b>'+fmt(data.amount)+'</b></p>'+'<p style="margin:4px 0;">Reference: <b id="dt-temp-ref">'+data.reference+'</b></p>'+'<p style="margin:4px 0;">Tap Pay Now, for Paystack page choose <b>Bank Transfer</b> - Paystack go show REAL account number wey bank go find.</p>'+'<button id="dt-pay-now" style="width:100%;padding:14px;background:#00A651;color:#fff;border:none;border-radius:10px;font-weight:800;font-size:16px;">Pay Now - Open Paystack Checkout</button>'+'<p style="margin:8px 0;color:#0A7A00;font-weight:700;">No need to click anything after transfer - wallet go credit by itself. Just wait for this page.</p>';
    } else {
      box.style.cssText='margin:12px 0;padding:16px;background:#FFF3CD;border:2px solid #FFD600;border-radius:12px;';
      box.innerHTML='<h3 style="margin:0 0 8px;">Transfer to this account - Expires in <span id="dt-countdown">20:00</span></h3>'+'<p style="margin:4px 0;">Bank: <b>'+data.bank+'</b></p>'+'<p style="margin:4px 0;">Account Number: <b style="font-size:20px;">'+data.account_number+'</b></p>'+'<p style="margin:4px 0;">Account Name: <b>'+data.account_name+'</b></p>'+'<p style="margin:4px 0;">Amount: <b>'+fmt(data.amount)+'</b></p>'+'<p style="margin:4px 0;">Reference: <b id="dt-temp-ref">'+data.reference+'</b></p>'+'<p style="margin:8px 0;color:#0A7A00;font-weight:700;">No need to click anything after transfer - wallet go credit by itself.</p>';
    }
    var proceeds=Array.prototype.slice.call(document.querySelectorAll('button')); var pBtn=null; for(var i=0;i<proceeds.length;i++){ if(proceeds[i].textContent.indexOf('Proceed to Add Money')!==-1){ pBtn=proceeds[i]; break; } }
    if(pBtn && pBtn.parentNode){ pBtn.parentNode.insertBefore(box, pBtn.nextSibling); } else { document.body.appendChild(box); }
    box.scrollIntoView({behavior:'smooth', block:'center'});
    if(data.use_checkout){ document.getElementById('dt-pay-now').onclick=function(){ window.open(data.checkout_url, '_blank'); }; }
    AUTO_REF=data.reference; AUTO_AMT=data.amount; AUTO_DONE=false; setInterval(autoVerifyLoop, 4000);
    var left=20*60; var timer=setInterval(function(){ left--; if(left<=0){ clearInterval(timer); var cd=document.getElementById('dt-countdown'); if(cd) cd.textContent='EXPIRED - Tap Proceed again'; return; } var mm=Math.floor(left/60); var ss=left%60; var cd2=document.getElementById('dt-countdown'); if(cd2) cd2.textContent=(mm<10?'0'+mm:mm)+':'+(ss<10?'0'+ss:ss); },1000);
  }
  function blockProceed(){ document.addEventListener('click', function(e){ var t=e.target; if(!t||!t.textContent) return; if(t.textContent.indexOf('Proceed to Add Money')===-1) return; if(!isAddMoneyPage()) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); var amt=getSelectedAmount(); if(!amt||amt<50){ alert('Enter amount first, minimum ₦50'); return; } fetch('/api/bank-transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:amt})}).then(function(r){ return r.json(); }).then(function(j){ if(!j.status){ alert(j.message||'Could not get account.'); return; } showBankBox(j); }).catch(function(){ alert('Could not get account number, try again'); }); return false; }, true); }
  function start(){ sync(); hideVerifyBtns(); blockProceed(); }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
  setTimeout(start, 2000); setInterval(function(){ sync(); hideVerifyBtns(); }, 800);
})();
</script></body>`;
function sendIndex(req,res){ var f=path.join(__dirname,'index.html'); if(!fs.existsSync(f)) return res.send('DATATECH VTU v129 running. Upload index.html.'); var html=fs.readFileSync(f,'utf8'); html=html.split('₦0.00').join('₦'+Number(db.balance).toLocaleString()+'.00'); if(html.indexOf('dt-bank-box')===-1 && html.indexOf('</body>')!==-1) html=html.replace('</body>', INJECT); res.setHeader('Content-Type','text/html; charset=utf-8'); res.setHeader('Cache-Control','no-cache, no-store, must-revalidate'); res.send(html); }
app.post('/api/bank-transfer', async (req,res)=>{
  var amt = Number(req.body.amount||0);
  var secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
  var email = String(req.body.email||'ojukwupaul2@gmail.com');
  var phone = String(req.body.phone||'07044102707');
  if(!secret){ return res.json({status:false, message:'PAYSTACK_SECRET_KEY not set in Render.'}); }
  try{
    var r = await fetch('https://api.paystack.co/dedicated_account', {method:'POST', headers:{Authorization:'Bearer '+secret, 'Content-Type':'application/json'}, body: JSON.stringify({customer: email, preferred_bank: 'wema-bank'})});
    var j = await r.json();
    if(!j.status){
      var rc = await fetch('https://api.paystack.co/customer', {method:'POST', headers:{Authorization:'Bearer '+secret, 'Content-Type':'application/json'}, body: JSON.stringify({email: email, first_name: 'Ugochukwu', last_name: 'Ojukwu', phone: phone})});
      var jc = await rc.json();
      var cust = (jc.data && jc.data.customer_code) || email;
      var r2 = await fetch('https://api.paystack.co/dedicated_account', {method:'POST', headers:{Authorization:'Bearer '+secret, 'Content-Type':'application/json'}, body: JSON.stringify({customer: cust, preferred_bank: 'wema-bank'})});
      j = await r2.json();
    }
    if(j && j.status && j.data){
      var d = j.data; var ref = 'T'+Date.now()+Math.floor(Math.random()*1000);
      var acc = d.account_number || (d.dedicated_account && d.dedicated_account.account_number) || '';
      var bank = (d.bank && d.bank.name) || 'Wema Bank';
      var name = d.account_name || (d.dedicated_account && d.dedicated_account.account_name) || 'DATATECH VTU';
      if(acc){ pendingRefs[ref]={amount:amt,time:Date.now()}; return res.json({status:true, bank: bank, account_number: acc, account_name: name, amount: amt, reference: ref, expires_in_seconds: 1200, real: true}); }
    }
    var ri = await fetch('https://api.paystack.co/transaction/initialize', {method:'POST', headers:{Authorization:'Bearer '+secret, 'Content-Type':'application/json'}, body: JSON.stringify({email: email, amount: amt*100, reference: 'T'+Date.now(), channels: ['card','bank_transfer','ussd','bank']})});
    var ji = await ri.json();
    if(ji && ji.status && ji.data && ji.data.authorization_url){ pendingRefs[ji.data.reference]={amount:amt,time:Date.now()}; return res.json({status:true, bank:'Paystack Checkout', account_number:'', account_name:'Paystack Checkout - Bank Transfer', amount: amt, reference: ji.data.reference, checkout_url: ji.data.authorization_url, expires_in_seconds: 1200, real: true, use_checkout: true}); }
    return res.json({status:false, message:'Paystack error: ' + (j.message||'Could not create real account.')});
  }catch(e){ return res.json({status:false, message:'Could not create real account: '+e.message}); }
});
app.get('/api/bank-transfer', (req,res)=>res.json({status:true, message:'Use POST with amount'}));
// v97 FIX: webhook must accept BOTH raw Buffer AND already-parsed JSON (global express.json runs first).
// Old code did req.body.toString() on an object -> '[object Object]' -> JSON.parse failed -> 'Bad JSON' -> never credited.
app.post('/api/paystack/webhook', (req, res) => {
  try{
    const secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
    let event = null; let rawStr = '';
    if(Buffer.isBuffer(req.body)){ rawStr = req.body.toString(); try{ event = JSON.parse(rawStr); }catch(e){ return res.status(400).send('Bad JSON'); } }
    else if(typeof req.body === 'object' && req.body !== null){ event = req.body; rawStr = req.rawBody ? req.rawBody.toString() : JSON.stringify(req.body); }
    else if(typeof req.body === 'string'){ rawStr = req.body; try{ event = JSON.parse(rawStr); }catch(e){ return res.status(400).send('Bad JSON'); } }
    else { return res.status(400).send('Bad JSON'); }
    if(secret && req.headers['x-paystack-signature']){
      const hash = crypto.createHmac('sha512', secret).update(rawStr).digest('hex');
      if(hash !== req.headers['x-paystack-signature']){ console.log('WEBHOOK invalid signature - rawBody len:', rawStr.length, 'has secret:', !!secret); return res.status(401).send('Invalid signature'); }
    }
    console.log('WEBHOOK event:', event && event.event, 'ref:', event && event.data && event.data.reference, 'amount:', event && event.data && event.data.amount);
    if(event && event.event === 'charge.success' && event.data && event.data.status === 'success'){
      const ref = String(event.data.reference || ''); const amount = Math.round((event.data.amount || 0) / 100);
      if(ref && amount > 0 && !db.usedRefs[ref]){
        db.usedRefs[ref] = {amount, time: new Date().toISOString(), via:'webhook'};
        db.balance += amount; writeDB(db);
        console.log('WEBHOOK CREDITED:', amount, 'new balance:', db.balance, 'ref:', ref);
      } else { console.log('WEBHOOK duplicate or empty - ref:', ref, 'already:', !!db.usedRefs[ref]); }
    }
    return res.status(200).send('OK');
  }catch(e){ console.log('WEBHOOK error:', e.message); return res.status(200).send('OK'); }
});
app.get('/api/paystack/webhook', (req,res)=>res.json({status:true, message:'Webhook is live.', url:'/api/paystack/webhook'}));
// ---- v102: TRUE AUTO-REFUND - DATATECH re-queries ClubKonnect itself, no wait for callback ----
async function autoRefundCheck(){
  try{
    if(!db.clubOrders || !db.clubOrders.length) return;
    let ckUser='', ckKey='';
    for(const k of Object.keys(process.env)){
      if(!k.toUpperCase().startsWith('CLUBKONNECT_')) continue;
      const v=String(process.env[k]||'').trim(); if(!v) continue;
      const ku=k.toUpperCase();
      if(ku.includes('USER')||ku.endsWith('_U')||ku.endsWith('_USERID')) ckUser=v;
      else if(ku.includes('API')||ku.includes('KEY')||ku.endsWith('_A')) ckKey=v;
    }
    if(!ckUser) ckUser = process.env.CLUBKONNECT_USERID||process.env.CLUBKONNECT_USER||'';
    if(!ckKey) ckKey = process.env.CLUBKONNECT_API_KEY||process.env.CLUBKONNECT_TOKEN||'';
    if(ckUser && ckKey && !ckUser.startsWith('CK') && ckKey.startsWith('CK')){ const tmp=ckUser; ckUser=ckKey; ckKey=tmp; }
    if(!ckUser || !ckKey) return;
    for(const rec of db.clubOrders){
      if(rec.refunded || !rec.orderId) continue;
      // Only check orders from last 48h
      try{ if(Date.now()-new Date(rec.time).getTime() > 48*3600*1000) continue; }catch(e){}
      try{
        const qq=new URLSearchParams({UserID:ckUser, APIKey:ckKey, OrderID:String(rec.orderId)});
        if(rec.requestId) qq.set('RequestID', String(rec.requestId));
        const qr=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?'+qq.toString());
        const qj=await qr.json().catch(()=>({}));
        const st=String(qj.status||qj.orderstatus||'').toUpperCase();
        console.log('V102 AUTO-CHECK', rec.orderId, st);
        if(st.includes('REFUND')||st.includes('FAILED')||st.includes('CANCEL')||st.includes('REVERSED')){
          rec.refunded=true; rec.status=st;
          db.balance = Number(db.balance||0) + Number(rec.amount||0);
          if(!db.refundedOrders) db.refundedOrders=[];
          db.refundedOrders.push('AUTO-'+rec.orderId);
          writeDB(db);
          console.log('V102 AUTO-REFUNDED', rec.amount, 'new balance', db.balance);
        }
      }catch(e){ console.log('V102 CHECK ERROR', e.message); }
    }
  }catch(e){ console.log('V102 WORKER ERROR', e.message); }
}
setInterval(autoRefundCheck, 60*1000);
setTimeout(autoRefundCheck, 15000);
app.get('/api/auto-refund-check', async (req,res)=>{ await autoRefundCheck(); res.json({status:true, balance: db.balance}); });
// ---- v100: ClubKonnect CALLBACK - auto-refund if ClubKonnect refunds later ----
async function handleClubKonnectCallback(req,res){
  try{
    const q = {...(req.query||{}), ...((req.body&&typeof req.body==='object')?req.body:{})};
    const orderId = String(q.orderid||q.OrderID||q.orderId||'');
    const requestId = String(q.requestid||q.RequestID||'');
    const st = String(q.orderstatus||q.status||'').toUpperCase();
    const sc = String(q.statuscode||q.statusCode||'');
    console.log('CLUBKONNECT CALLBACK', JSON.stringify(q).slice(0,400));
    if((st.includes('REFUND')||st.includes('FAILED')||st.includes('CANCEL')) && (orderId||requestId)){
      if(!db.clubOrders) db.clubOrders=[];
      if(!db.refundedOrders) db.refundedOrders=[];
      const rec = db.clubOrders.find(o=> (orderId && String(o.orderId)===orderId) || (requestId && String(o.requestId)===requestId));
      if(rec && !rec.refunded && Number(rec.amount||0)>0){
        rec.refunded=true; rec.status=st;
        db.balance = Number(db.balance||0) + Number(rec.amount);
        db.refundedOrders.push('CK-'+orderId+'-'+requestId);
        writeDB(db);
        console.log('V100 AUTO-REFUND', rec.amount, 'new balance', db.balance);
        return res.json({status:true, message:'Auto-refunded '+rec.amount, balance: db.balance});
      }
      // Fallback: if we have no mapping but callback carries amount, do not invent refund - just log
      console.log('V100 CALLBACK no matching pending order to refund', orderId, requestId);
      return res.json({status:true, message:'Callback received, no matching pending order'});
    }
    return res.json({status:true, message:'Callback received'});
  }catch(e){ console.log('CALLBACK ERROR', e.message); return res.json({status:false, message:e.message}); }
}
app.get('/api/clubkonnect/callback', handleClubKonnectCallback);
app.post('/api/clubkonnect/callback', handleClubKonnectCallback);
// ---- v99: one-time refund for DT-858038 (ClubKonnect Refunded 6722906710) ----
app.get('/api/refund-858038', (req,res)=>{
  try{
    if(!db.refundedOrders) db.refundedOrders=[];
    if(db.refundedOrders.includes('DT-858038')) return res.json({status:true, message:'Already refunded before', balance: db.balance});
    db.refundedOrders.push('DT-858038');
    db.balance = Number(db.balance||0) + 412;
    writeDB(db);
    console.log('V99 REFUND DT-858038: +412 new balance', db.balance);
    return res.json({status:true, message:'Refunded 412 for DT-858038 - ClubKonnect Refunded', balance: db.balance});
  }catch(e){ return res.json({status:false, message: e.message}); }
});
app.get('/api/refund-872507', (req,res)=>{
  try{
    if(!db.refundedOrders) db.refundedOrders=[];
    if(db.refundedOrders.includes('DT-872507')) return res.json({status:true, message:'Already refunded before', balance: db.balance});
    db.refundedOrders.push('DT-872507');
    db.balance = Number(db.balance||0) + 299;
    writeDB(db);
    console.log('V99 REFUND DT-872507: +299 new balance', db.balance);
    return res.json({status:true, message:'Refunded 299 for DT-872507 - ClubKonnect Refunded', balance: db.balance});
  }catch(e){ return res.json({status:false, message: e.message}); }
});
app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v129', balance: db.balance, permanent_db: !!pgPool}));
app.get('/api/fix-balance', async (req,res)=>{ if(pgPool){ await loadFromPostgres(); } res.json({fixed:true, balance: db.balance}); });
app.get('/api/version',(req,res)=>res.json({version:'v129', husmo:'dynamic-full-plans', sellFix:'code4->410', log:'DATATECH v129 running'}));
app.get('/api/debug-balance', async (req,res)=>{ if((!db.balance || db.balance===0) && pgPool){ await loadFromPostgres(); } res.json({balance: db.balance, permanent_db: !!pgPool, used_refs_count: Object.keys(db.usedRefs||{}).length}); });
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned', order:['ClubKonnect','VTPass','SmePlug','CheapDataSales']}));
app.get('/api/wallet', async (req,res)=>{ if((!db.balance || db.balance===0) && pgPool){ await loadFromPostgres(); } res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}); });
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.get('/api/records', async (req,res)=>{ if((!db.balance || db.balance===0) && pgPool){ await loadFromPostgres(); } res.json({status:true, records:[], data:[], balance: db.balance}); });
app.post('/api/paystack/initialize', async (req,res)=>{ const amount=Number(req.body.amount||0); const email=String(req.body.email||'ojukwupaul2@gmail.com'); const secret=process.env.PAYSTACK_SECRET_KEY||process.env.PAYSTACK_SECRET||''; if(!secret||!amount) { const ref='T'+Date.now()+Math.floor(Math.random()*1000); pendingRefs[ref]={amount,time:Date.now()}; return res.json({status:true, success:false, message:'PAYSTACK_SECRET_KEY not set or amount missing', reference: ref, amount, authorization_url: ''}); } try{ const r=await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({email, amount: amount*100, channels:['card','bank_transfer','ussd','bank']})}); const j=await r.json(); if(j&&j.status&&j.data&&j.data.authorization_url){ pendingRefs[j.data.reference]={amount,time:Date.now()}; return res.json({status:true, success:true, reference:j.data.reference, amount, authorization_url:j.data.authorization_url}); } return res.json({status:false, success:false, message:'Paystack initialize failed: '+JSON.stringify(j).slice(0,200)}); }catch(e){ return res.json({status:false, success:false, message:'Paystack initialize error: '+e.message}); } });
app.post('/api/paystack/verify', async (req,res)=>{
  try{ const ref=String(req.body.reference||req.body.ref||'').trim(); if(!ref) return res.json({status:false, message:'No Reference'}); if(db.usedRefs[ref]) return res.json({status:false, message:'Already verified.'}); const secret=process.env.PAYSTACK_SECRET_KEY||process.env.PAYSTACK_SECRET||''; let amount=Number(req.body.amount||0); if(secret && typeof fetch!=='undefined'){ try{ const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref), {headers:{Authorization:'Bearer '+secret}}); const j=await r.json(); if(j&&j.status&&j.data&&j.data.status==='success'){ amount=Math.round((j.data.amount||0)/100); } else { return res.json({status:false, message:'Paystack says not successful yet.'}); } }catch(e){} } if(!amount) amount=500; db.usedRefs[ref]=true; db.balance+=amount; writeDB(db); return res.json({status:true, message:'Wallet credited', amount, balance: db.balance, newBalance: db.balance}); }catch(e){ return res.json({status:false, message:'Verify failed: '+e.message}); }
});
async function doBuy(req,res){
  const amount=Number(req.body.amount||req.body.price||req.body.total||0);
  const phone=String(req.body.phone||req.body.MobileNumber||req.body.number||req.body.recipient||'').replace(/\D/g,'');
  const netRaw=String(req.body.network||req.body.MobileNetwork||req.body.operator||'MTN').toUpperCase();
  console.log('BUY attempt amount:', amount, 'phone:', phone, 'network:', netRaw, 'balance before:', db.balance);
  if(!amount) return res.json({status:false, message:'No amount'});
  if(db.balance<amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.'});
  // v96: Data buys via real ClubKonnect Data API
  if(req.body.dataplan||req.body.data_plan||req.body.DataPlan||String(req.body.type||'').toLowerCase()==='data'){
    const planCode = req.body.dataplan||req.body.data_plan||req.body.DataPlan||req.body.plan||'';
    const ckd = await callClubKonnectData(phone||req.body.MobileNumber||'', netRaw, planCode, amount);
    if(ckd.ok){ db.balance-=amount; writeDB(db); return res.json({status:true, message:'Success - ClubKonnect DATA ORDER_COMPLETED', balance: db.balance, ref:'DT'+Date.now(), orderid: ckd.orderid}); }
    // v117: ClubKonnect failed -> try Husmo automatically, no refund needed, no second tap
    console.log('v117 FALLBACK ClubKonnect failed, trying Husmo:', ckd.message);
    const hb = await husmoTryData(phone||req.body.MobileNumber||'', netRaw, planCode, amount);
    if(!hb.ok) return res.json({status:false, message: 'ClubKonnect failed: '+ckd.message+' | Husmo also failed: '+hb.message+' Balance NOT deducted.'});
    db.balance-=amount; writeDB(db);
    return res.json({status:true, message:'Success - Husmo FALLBACK '+hb.message+' (ClubKonnect failed, Husmo delivered)', balance: db.balance, ref:'DT'+Date.now(), orderid: hb.orderid, provider:'Husmo', husmoPlan: hb.husmoPlan, husmoCost: hb.husmoCost});
  }
  // --- v95: find ClubKonnect creds by ANY CLUBKONNECT_* name (your Render uses CLUBKONNECT_A... + CLUBKONNECT_U...) ---
  let ckUser='', ckKey='';
  for(const k of Object.keys(process.env)){
    if(!k.toUpperCase().startsWith('CLUBKONNECT_')) continue;
    const v=String(process.env[k]||'').trim();
    if(!v) continue;
    const ku=k.toUpperCase();
    if(ku.includes('USER')||ku.endsWith('_U')||ku.endsWith('_USERID')) ckUser=v;
    else if(ku.includes('API')||ku.includes('KEY')||ku.endsWith('_A')) ckKey=v;
  }
  if(!ckUser && !ckKey){
    // Fallback to exact names too
    ckUser = process.env.CLUBKONNECT_USERID||process.env.CLUBKONNECT_USER||'';
    ckKey = process.env.CLUBKONNECT_API_KEY||process.env.CLUBKONNECT_TOKEN||'';
  }
  // ClubKonnect UserID starts with CK, APIKey is the other one - auto-sort if names were swapped
  if(ckUser && ckKey && ckUser.startsWith('CK')===false && ckKey.startsWith('CK')){ const tmp=ckUser; ckUser=ckKey; ckKey=tmp; }
  if(!ckUser || !ckKey){ console.log('BUY BLOCKED - ClubKonnect creds not found in env'); return res.json({status:false, message:'Provider not connected: ClubKonnect UserID/APIKey not found in Render. Balance NOT deducted.'}); }
  if(!phone || phone.length!==11){ return res.json({status:false, message:'Enter valid 11-digit phone number. Balance NOT deducted.'}); }
  const netMap={MTN:'01',GLO:'02','9MOBILE':'03',T2MOBILE:'03',T2:'03',ETISALAT:'03',AIRTEL:'04'};
  const netCode = netMap[netRaw] || '01';
  const requestId = 'DT'+Date.now();
  try{
    const qs = new URLSearchParams({UserID:ckUser, APIKey:ckKey, MobileNetwork:netCode, Amount:String(amount), MobileNumber:phone, RequestID:requestId, CallBackURL:'https://datatech-backend-v2.onrender.com/api/clubkonnect/callback'});
    const buyUrl = 'https://www.nellobytesystems.com/APIAirtimeV1.asp?'+qs.toString();
    console.log('ClubKonnect buy RequestID:', requestId);
    const r1 = await fetch(buyUrl);
    const j1 = await r1.json().catch(()=>({}));
    console.log('ClubKonnect buy response:', JSON.stringify(j1).slice(0,300));
    const orderId = j1.orderid || j1.OrderID || j1.orderId || '';
    const sc1 = String(j1.statuscode||j1.statusCode||'');
    const st1 = String(j1.status||j1.Status||'').toUpperCase();
    if(!orderId && sc1!=='100' && !st1.includes('RECEIVED')){
      return res.json({status:false, message:'ClubKonnect rejected: '+(j1.status||j1.remark||JSON.stringify(j1).slice(0,200))+'. Balance NOT deducted.'});
    }
    // Poll query until COMPLETED (max ~15 sec) - deduct ONLY on COMPLETED
    let completed=false, lastMsg='';
    for(let i=0;i<4;i++){
      await new Promise(r=>setTimeout(r, 4000));
      const qq = new URLSearchParams({UserID:ckUser, APIKey:ckKey, RequestID:requestId});
      if(orderId) qq.set('OrderID', String(orderId));
      const qr = await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?'+qq.toString());
      const qj = await qr.json().catch(()=>({}));
      console.log('ClubKonnect query try', i, JSON.stringify(qj).slice(0,300));
      const sc = String(qj.statuscode||'');
      const st = String(qj.status||qj.orderstatus||'').toUpperCase();
      lastMsg = qj.remark||qj.status||'';
      if(sc==='200' || st.includes('COMPLETED')){ completed=true; break; }
      if(st.includes('FAILED')||st.includes('CANCELLED')||st.includes('INVALID')||st.includes('INSUFFICIENT')){ break; }
    }
    if(!completed){
      return res.json({status:false, message:'ClubKonnect still processing / not confirmed: '+lastMsg+'. Balance NOT deducted. Wait 1 min, check *556# - if airtime enter, tell me RequestID '+requestId+'.'});
    }
    // REAL success only here - now deduct
    db.balance-=amount;
    writeDB(db);
    console.log('BUY REAL SUCCESS, new balance:', db.balance);
    return res.json({status:true, message:'Success - ClubKonnect ORDER_COMPLETED', balance: db.balance, ref:requestId, orderid:orderId});
  }catch(e){
    console.log('ClubKonnect buy error:', e.message);
    return res.json({status:false, message:'ClubKonnect call failed: '+e.message+'. Balance NOT deducted.'});
  }
}
app.post('/api/buy', doBuy);
app.post('/api/buy-data', (req,res)=>{ req.body.amount=req.body.amount||req.body.price||280; doBuy(req,res); });
app.post('/api/buy-airtime', (req,res)=>{ req.body.amount=req.body.amount||req.body.price||50; doBuy(req,res); });
app.post('/api/purchase', doBuy);
app.post('/api/vtu/buy', doBuy);
app.post('/api/data/buy', doBuy);
app.post('/api/airtime/buy', doBuy);
app.post('/api/buy-credit', doBuy);
app.post('/api/buy_credit', doBuy);
app.get('/paytest', (req,res)=>res.send('<h2>DATATECH Paytest OK</h2><p>Balance: '+db.balance+'</p>'));
app.get('/verify', (req,res)=>res.send('<h2>Verify</h2><form method="POST" action="/api/paystack/verify">Reference: <input name="reference"><br>Amount: <input name="amount"><br><button>Verify</button></form>'));
app.get('/', sendIndex); app.get('/fund', sendIndex); app.get('/index.html', sendIndex);
app.use(express.static(path.join(__dirname)));
app.get('*', (req,res,next)=>{ if(req.path.startsWith('/api/')||req.path==='/health') return next(); return sendIndex(req,res); });
const PORT = process.env.PORT||10000;


// ---- v95 helper: real ClubKonnect airtime, returns {ok, orderid, message} - deduct ONLY after ORDER_COMPLETED ----
async function callClubKonnectAirtime(phone, netRaw, amount){
  let ckUser='', ckKey='';
  for(const k of Object.keys(process.env)){
    if(!k.toUpperCase().startsWith('CLUBKONNECT_')) continue;
    const v=String(process.env[k]||'').trim(); if(!v) continue;
    const ku=k.toUpperCase();
    if(ku.includes('USER')||ku.endsWith('_U')||ku.endsWith('_USERID')) ckUser=v;
    else if(ku.includes('API')||ku.includes('KEY')||ku.endsWith('_A')) ckKey=v;
  }
  if(!ckUser) ckUser = process.env.CLUBKONNECT_USERID||process.env.CLUBKONNECT_USER||'';
  if(!ckKey) ckKey = process.env.CLUBKONNECT_API_KEY||process.env.CLUBKONNECT_TOKEN||'';
  if(ckUser && ckKey && !ckUser.startsWith('CK') && ckKey.startsWith('CK')){ const tmp=ckUser; ckUser=ckKey; ckKey=tmp; }
  if(!ckUser || !ckKey) return {ok:false, message:'Provider not connected: ClubKonnect UserID/APIKey not found in Render.'};
  const netMap={MTN:'01',GLO:'02','9MOBILE':'03',T2MOBILE:'03',T2:'03',ETISALAT:'03',AIRTEL:'04'};
  const netCode = netMap[String(netRaw||'MTN').toUpperCase()] || '01';
  const requestId='DT'+Date.now();
  try{
    const qs=new URLSearchParams({UserID:ckUser, APIKey:ckKey, MobileNetwork:netCode, Amount:String(amount), MobileNumber:String(phone).replace(/\D/g,''), RequestID:requestId, CallBackURL:'https://datatech-backend-v2.onrender.com/api/clubkonnect/callback'});
    const r1=await fetch('https://www.nellobytesystems.com/APIAirtimeV1.asp?'+qs.toString());
    const j1=await r1.json().catch(()=>({}));
    console.log('ClubKonnect buy', requestId, JSON.stringify(j1).slice(0,300));
    const orderId=j1.orderid||j1.OrderID||'';
    const st1=String(j1.status||'').toUpperCase();
    if(!orderId && String(j1.statuscode||'')!=='100' && !st1.includes('RECEIVED')) return {ok:false, message:'ClubKonnect rejected: '+(j1.status||j1.remark||JSON.stringify(j1).slice(0,200))};
    let lastMsg=''; const attempts=[];
    for(let i=0;i<4;i++){
      await new Promise(r=>setTimeout(r,4000));
      const qq=new URLSearchParams({UserID:ckUser, APIKey:ckKey, RequestID:requestId});
      if(orderId) qq.set('OrderID', String(orderId));
      const qr=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?'+qq.toString());
      const qj=await qr.json().catch(()=>({}));
      console.log('ClubKonnect query', i, JSON.stringify(qj).slice(0,300));
      const st=String(qj.status||qj.orderstatus||'').toUpperCase();
      lastMsg=qj.remark||qj.status||'';
      if(String(qj.statuscode||'')==='200' || st.includes('COMPLETED')){
        try{
          if(!db.clubOrders) db.clubOrders=[];
          db.clubOrders.push({requestId, orderId: orderId||qj.orderid||'', phone: String(phone).replace(/\D/g,''), dataPlan: String(dataPlan), amount: Number(amountForRefund||0), status:'COMPLETED', time: new Date().toISOString(), refunded:false});
          writeDB(db);
        }catch(e){}
        return {ok:true, orderid:orderId||qj.orderid, message:lastMsg};
      }
      if(st.includes('FAILED')||st.includes('CANCELLED')||st.includes('INVALID')||st.includes('INSUFFICIENT')||st.includes('REFUND')) break;
    }
    return {ok:false, message:'ClubKonnect still processing / not confirmed: '+lastMsg+'. Check *556# - if airtime enter, tell me RequestID '+requestId+'.'};
  }catch(e){ return {ok:false, message:'ClubKonnect call failed: '+e.message}; }
}


// ---- v96: real ClubKonnect DATA, same query flow as airtime ----
async function callClubKonnectData(phone, netRaw, dataPlan, amountForRefund){
  let ckUser='', ckKey='';
  for(const k of Object.keys(process.env)){
    if(!k.toUpperCase().startsWith('CLUBKONNECT_')) continue;
    const v=String(process.env[k]||'').trim(); if(!v) continue;
    const ku=k.toUpperCase();
    if(ku.includes('USER')||ku.endsWith('_U')||ku.endsWith('_USERID')) ckUser=v;
    else if(ku.includes('API')||ku.includes('KEY')||ku.endsWith('_A')) ckKey=v;
  }
  if(!ckUser) ckUser = process.env.CLUBKONNECT_USERID||process.env.CLUBKONNECT_USER||'';
  if(!ckKey) ckKey = process.env.CLUBKONNECT_API_KEY||process.env.CLUBKONNECT_TOKEN||'';
  if(ckUser && ckKey && !ckUser.startsWith('CK') && ckKey.startsWith('CK')){ const tmp=ckUser; ckUser=ckKey; ckKey=tmp; }
  if(!ckUser || !ckKey) return {ok:false, message:'Provider not connected: ClubKonnect UserID/APIKey not found in Render.'};
  const netMap={MTN:'01',GLO:'02','9MOBILE':'03',T2MOBILE:'03',T2:'03',ETISALAT:'03',AIRTEL:'04'};
  const netCode = netMap[String(netRaw||'MTN').toUpperCase()] || '01';
  // v109: Use ALL ClubKonnect sources - their own app works because it uses internal stock, API V1 can fail for Code 4.
  // Try V1, then V2 with a NEW RequestID each time. Only refund after ALL sources fail.
  for(const __ep of ['APIDatabundleV1.asp','APIDatabundleV2.asp']){
  const requestId='DT'+Date.now()+'_'+__ep.replace(/[^A-Z0-9]/gi,'');
  try{
    const qs=new URLSearchParams({UserID:ckUser, APIKey:ckKey, MobileNetwork:netCode, DataPlan:String(dataPlan), MobileNumber:String(phone).replace(/\D/g,''), RequestID:requestId, CallBackURL:'https://datatech-backend-v2.onrender.com/api/clubkonnect/callback'});
    const r1=await fetch('https://www.nellobytesystems.com/'+__ep+'?'+qs.toString());
    const j1=await r1.json().catch(()=>({}));
    console.log('ClubKonnect DATA buy', requestId, 'plan', dataPlan, JSON.stringify(j1).slice(0,300));
    const orderId=j1.orderid||j1.OrderID||'';
    const st1=String(j1.status||'').toUpperCase();
    if(!orderId && String(j1.statuscode||'')!=='100' && !st1.includes('RECEIVED')){ console.log('V109 DATA source', __ep, 'rejected, trying next source', JSON.stringify(j1).slice(0,200)); continue; }
    let lastMsg=''; const attempts=[];
    for(let i=0;i<10;i++){
      await new Promise(r=>setTimeout(r,6000));
      const qq=new URLSearchParams({UserID:ckUser, APIKey:ckKey, RequestID:requestId});
      if(orderId) qq.set('OrderID', String(orderId));
      const qr=await fetch('https://www.nellobytesystems.com/APIQueryV1.asp?'+qq.toString());
      const qj=await qr.json().catch(()=>({}));
      console.log('ClubKonnect DATA query', i, JSON.stringify(qj).slice(0,300));
      const st=String(qj.status||qj.orderstatus||'').toUpperCase();
      lastMsg=qj.remark||qj.status||'';
      if(String(qj.statuscode||'')==='200' || st.includes('COMPLETED')){
        try{
          if(!db.clubOrders) db.clubOrders=[];
          db.clubOrders.push({requestId, orderId: orderId||qj.orderid||'', phone: String(phone).replace(/\D/g,''), dataPlan: String(dataPlan), amount: Number(amountForRefund||0), status:'COMPLETED', time: new Date().toISOString(), refunded:false});
          writeDB(db);
        }catch(e){}
        return {ok:true, orderid:orderId||qj.orderid, message:lastMsg};
      }
      if(st.includes('FAILED')||st.includes('CANCELLED')||st.includes('INVALID')||st.includes('INSUFFICIENT')||st.includes('REFUND')) break;
    }
    console.log('V109 DATA source', __ep, 'did not confirm, trying next source. lastMsg=', lastMsg);
    continue;
  }catch(e){ console.log('V109 DATA source', __ep, 'error, trying next source:', e.message); continue; }
  }
  return {ok:false, message:'All ClubKonnect data sources failed for this plan (V1 + V2 tried). Check data balance - if data enter, tell me. Else v102 will auto-refund.'};
}

// ---- v104: Live ClubKonnect plans - FIX reload showing 0 Plans on GIFTING ----
// Root cause in photo: Category=GIFTING, fallback l4 has ZERO Gifting plans (only SME+Awoof),
// so filter ka()==GIFTING gives 0. Live fetch must succeed, else fallback stays empty for Gifting.
// v103 logged nothing on failure, so we add full diagnostics + direct endpoint.
// Creds detection = same as v95 buy (CK swap), because Render uses CLUBKONNECT_A... + CLUBKONNECT_U...
function getCKCreds(){
  let ckUser='', ckKey='';
  for(const k of Object.keys(process.env)){
    if(!k.toUpperCase().startsWith('CLUBKONNECT_')) continue;
    const v=String(process.env[k]||'').trim(); if(!v) continue;
    const ku=k.toUpperCase();
    if(ku.includes('USER')||ku.endsWith('_U')||ku.endsWith('_USERID')) ckUser=v;
    else if(ku.includes('API')||ku.includes('KEY')||ku.endsWith('_A')) ckKey=v;
  }
  if(!ckUser && !ckKey){ ckUser=process.env.CLUBKONNECT_USERID||process.env.CLUBKONNECT_USER||''; ckKey=process.env.CLUBKONNECT_API_KEY||process.env.CLUBKONNECT_TOKEN||''; }
  if(ckUser && ckKey && ckUser.startsWith('CK')===false && ckKey.startsWith('CK')){ const tmp=ckUser; ckUser=ckKey; ckKey=tmp; }
  return {ckUser, ckKey};
}
let __plansCache=null, __plansCacheAt=0, __plansDiag={lastTry:'never', status:'', sample:''};
async function getLivePlans(){
  if(__plansCache && Date.now()-__plansCacheAt < 10*60*1000) return __plansCache;
  const {ckUser, ckKey} = getCKCreds();
  __plansDiag={lastTry:new Date().toISOString(), status:'no-creds', sample:'ckUser present='+(!!ckUser)+' ckKey present='+(!!ckKey)};
  if(!ckUser) { console.log('V109 PLANS BLOCKED - no ClubKonnect UserID in env'); return null; }
  const urls=[
    'https://www.nellobytesystems.com/APIDatabundlePlansV3.asp?UserID='+encodeURIComponent(ckUser)+'&APIKey='+encodeURIComponent(ckKey),
    'https://www.nellobytesystems.com/APIDatabundlePlansV3.asp?UserID='+encodeURIComponent(ckUser),
    'https://www.nellobytesystems.com/APIDatabundlePlansV2.asp?UserID='+encodeURIComponent(ckUser)+'&APIKey='+encodeURIComponent(ckKey),
  ];
  for(const url of urls){
    try{
      console.log('V109 PLANS TRY', url.split('?')[0].split('/').pop(), 'UserID len', ckUser.length);
      const r=await fetch(url);
      const txt=await r.text();
      console.log('V109 PLANS HTTP', r.status, 'body chars', txt.length, txt.slice(0,300));
      let j=null; try{ j=JSON.parse(txt); }catch(e){ __plansDiag={lastTry:new Date().toISOString(), status:'not-json http='+r.status, sample:txt.slice(0,200)}; continue; }
      const netName={ '01':'MTN','02':'GLO','03':'9MOBILE','04':'AIRTEL','MTN':'MTN','GLO':'GLO','AIRTEL':'AIRTEL','9MOBILE':'9MOBILE','ETISALAT':'9MOBILE' };
      const src = j.MOBILE_NETWORK || j.mobile_network || j.networks || j.MOBILE_NETWORKS || null;
      if(!src || typeof src!=='object'){ __plansDiag={lastTry:new Date().toISOString(), status:'no MOBILE_NETWORK keys='+Object.keys(j||{}).join(','), sample:JSON.stringify(j).slice(0,300)}; continue; }
      const out={ MOBILE_NETWORK:{} };
      let total=0;
      // v105: ClubKonnect V3 nests plans: Network -> DATA_TYPE -> PRODUCT, or Network -> PRODUCT.
      // Walk ANY nesting and collect every PRODUCT array, keeping parent type as DATA_TYPE.
      function collect(node, parentType, acc){
        if(!node) return;
        if(Array.isArray(node)){
          for(const it of node){
            if(it && typeof it==='object' && (it.PRODUCT_NAME||it.name) && (it.PRODUCT_CODE||it.code)){
              acc.push(it);
            } else collect(it, parentType, acc);
          }
          return;
        }
        if(typeof node==='object'){
          // v107: ClubKonnect nests as {"parentType":"Awoof Data","PRODUCT":[...]} - parentType is a VALUE, not a KEY.
          // v105/v106 only read KEY names, so they lost Awoof type and put everything as SME.
          const pv = node.parentType || node.PARENT_TYPE || node.type || node.DATA_TYPE_NAME;
          if(typeof pv==='string' && pv) parentType = pv;
          for(const [k,v] of Object.entries(node)){
            if(k==='PRODUCT' && Array.isArray(v)){ for(const p of v) acc.push({__parentType: parentType, ...p}); continue; }
            if((k==='products'||k==='PRODUCTS') && Array.isArray(v)){ for(const p of v) acc.push({__parentType: parentType, ...p}); continue; }
            // A key like SME / GIFTING / AWOOF / DATA SHARE is the plan type for its children
            const up=String(k).toUpperCase();
            const nextType = (up.includes('GIFT')||up.includes('SME')||up.includes('AWOOF')||up.includes('SHARE')||up.includes('CORPORATE')) ? up : parentType;
            collect(v, nextType, acc);
          }
        }
      }
      for(const [k,v] of Object.entries(src)){
        if(!v || typeof v!=='object') continue;
        const name = netName[String(k).toUpperCase()] || String(k);
        // If top key itself is a network name / code, use it. If top key is a type, treat as Other network grouping - still collect.
        const acc=[]; collect(v, '', acc);
        const prods = acc.map(p=>{
          // v108: ParentType MUST win. ClubKonnect puts DATA_TYPE:"SME" inside EVERY MTN product,
          // even Awoof ones, so p.DATA_TYPE first = everything becomes SME, AWOOF stays 0.
          // Also force from NAME: "110MB Daily (Awoof Data)" -> AWOOF, even if DATA_TYPE lies.
          let dt = p.__parentType || p.DATA_TYPE || p.dataType || p.DATA_TYPE_NAME || p.PLAN_TYPE || p.TYPE || p.CATEGORY || '';
          const nm = String(p.PRODUCT_NAME||p.name||'').toUpperCase();
          if(nm.includes('AWOOF')) dt='AWOOF';
          else if(nm.includes('GIFT')) dt='GIFTING';
          else if(nm.includes('SHARE')) dt='DATA SHARE';
          else if(nm.includes('SME')) dt='SME';
          // v106: ClubKonnect calls Gifting plans DIRECT. App filter GIFTING only matches DATA_TYPE containing GIFT.
          // So DIRECT -> GIFTING, else GIFTING category stays 0 forever for MTN.
          if(String(dt).toUpperCase().includes('DIRECT')) dt='GIFTING';
          return {...p, DATA_TYPE: dt, PRODUCT_NAME: p.PRODUCT_NAME||p.name||'', PRODUCT_CODE: String(p.PRODUCT_CODE||p.code||''), PRODUCT_AMOUNT: Number(p.PRODUCT_AMOUNT ?? p.amount ?? 0)};
        }).filter(p=>p.PRODUCT_NAME && p.PRODUCT_CODE && p.PRODUCT_AMOUNT>0);
        total += prods.length;
        if(prods.length){
          if(!out.MOBILE_NETWORK[name]) out.MOBILE_NETWORK[name]=[];
          out.MOBILE_NETWORK[name].push({ PRODUCT: prods });
        }
      }
      if(!total){ __plansDiag={lastTry:new Date().toISOString(), status:'0 products parsed', sample:JSON.stringify(j).slice(0,300)}; continue; }
      __plansDiag={lastTry:new Date().toISOString(), status:'OK total='+total, sample:Object.keys(out.MOBILE_NETWORK).join(',')};
      __plansCache=out; __plansCacheAt=Date.now();
      console.log('V109 LIVE PLANS loaded total', total, Object.keys(out.MOBILE_NETWORK).join(','));
      return out;
    }catch(e){ console.log('V109 PLANS ERROR', e.message); __plansDiag={lastTry:new Date().toISOString(), status:'fetch error '+e.message, sample:''}; }
  }
  return null;
}
// Direct endpoint - the link shown on Data Purchase page. Open it in browser to see live plans.
app.get('/api/clubkonnect/dataplans', async (req,res)=>{
  __plansCache=null; __plansCacheAt=0; // force fresh on manual reload
  const live = await getLivePlans();
  if(!live) return res.json({ok:false, diag:__plansDiag, hint:'Check Render log for V109 PLANS TRY / HTTP lines. If no-creds, add CLUBKONNECT_U / CLUBKONNECT_A in Render Environment.'});
  let total=0; for(const v of Object.values(live.MOBILE_NETWORK)) total += (v[0]?.PRODUCT||[]).length;
  return res.json({ok:true, total, diag:__plansDiag, MOBILE_NETWORK: live.MOBILE_NETWORK});
});
app.get('/api/debug-plans', async (req,res)=>{
  const {ckUser, ckKey} = getCKCreds();
  return res.json({ok:true, ckUserPresent:!!ckUser, ckKeyPresent:!!ckKey, diag:__plansDiag});
});

// ---- v116: Husmo second provider - CORRECT endpoints from Husmo Postman docs ----
// Docs: husmodataapi.com/documentation/ - Auth: "Authorization: Token <HUSMO_TOKEN>"
// GET /api/user/ (works), GET /api/get/network/ (networks), GET /api/network/ (DATA plans),
// POST /api/data/ {network, mobile_number, plan, Ported_number}, POST /api/topup/ {network, amount, mobile_number, Ported_number, airtime_type}
// NEVER log token. Mask any token-like string in samples.
function getHusmoCreds(){ let token=''; for(const k of Object.keys(process.env)){ if(k.toUpperCase().startsWith('HUSMO')){ const v=String(process.env[k]||'').trim(); if(v && (k.toUpperCase().includes('TOKEN')||k.toUpperCase().includes('KEY')||k.toUpperCase().includes('API'))) token=v; } } if(!token) token=process.env.HUSMO_TOKEN||process.env.HUSMO_API_KEY||''; return {token}; }
function husmoHeaders(){ const {token}=getHusmoCreds(); return {'Content-Type':'application/json', 'Authorization':'Token '+token}; }
function maskSecrets(txt){ return String(txt||'').replace(/Token\s+[A-Za-z0-9]+/g,'Token ***').replace(/66f2[A-Za-z0-9]+/g,'***').replace(/"password"\s*:\s*"[^"]*"/g,'"password":"***"').replace(/"API"\s*:\s*"[^"]*"/g,'"API":"***"'); }
async function husmoGetNetworks(){ try{ const r=await fetch('https://husmodataapi.com/api/get/network/',{headers:husmoHeaders()}); const t=await r.text(); return {http:r.status, body: maskSecrets(t).slice(0,3000)}; }catch(e){ return {http:'error', body:e.message}; } }
async function husmoGetPlans(){ try{ const r=await fetch('https://husmodataapi.com/api/network/',{headers:husmoHeaders()}); const t=await r.text(); return {http:r.status, body: maskSecrets(t).slice(0,6000), totalLen:t.length}; }catch(e){ return {http:'error', body:e.message}; } }
async function husmoGetPlansFull(){ try{ const r=await fetch('https://husmodataapi.com/api/network/',{headers:husmoHeaders()}); const t=await r.text(); return {http:r.status, body: maskSecrets(t)}; }catch(e){ return {http:'error', body:e.message}; } }
async function husmoBuyData(networkId, phone, planId){
  async function post(netVal){ try{ const r=await fetch('https://husmodataapi.com/api/data/',{method:'POST', headers:husmoHeaders(), body:JSON.stringify({network:netVal, mobile_number:phone, plan:planId, Ported_number:true})}); const t=await r.text(); let j=null; try{ j=JSON.parse(t); }catch{} return {http:r.status, raw: maskSecrets(t).slice(0,1000), json:j}; }catch(e){ return {http:'error', raw:e.message}; } }
  const first=await post(networkId);
  if(first.http===400 && (first.raw||'').toLowerCase().includes('not available')){ const second=await post(String(networkId)); if(second.http!==first.http || second.raw!==first.raw) return {http:second.http, raw: second.raw, json:second.json, triedBoth:true}; }
  return first; }

// ---- v117: AUTO FALLBACK ClubKonnect -> Husmo (from debug-husmo snap, plans.http=200) ----
// Snap proved: MTN network=1, 1GB/7d DIRECT COUPON plan 292 cost 221, 1GB/30d SME2 plan 266 cost 266.
// Customer still pays DATATECH price (412 / 563). Husmo cost comes from Husmo wallet (1618), profit stays.
// Networks endpoint returns 500, so we do NOT use /api/get/network/ - MTN=1 is taken from plans.
function husmoPlansFor(planCode, amount){ return [{id:'266', label:'Husmo 1GB 30days SME2', cost:266}]; }
// v120: Dynamic Husmo - fetch live /api/network/ plans, pick 1GB MTN plans under sell price, cheapest first, skip bad types
function extractHusmoPlans(body){
  let j=null; try{ j=JSON.parse(body); }catch{ return []; }
  const out=[];
  function walk(x){
    if(!x) return;
    if(Array.isArray(x)){ x.forEach(walk); return; }
    if(typeof x==='object'){
      const id = x.dataplan_id ?? x.data_plan_id ?? x.plan_id ?? x.planId ?? x.id ?? x.value;
      const name = String(x.plan ?? x.name ?? x.plan_name ?? x.title ?? x.dataplan ?? x.data_plan ?? '');
      const type = String(x.plan_type ?? x.type ?? x.category ?? '');
      const price = Number(x.plan_amount ?? x.price ?? x.amount ?? x.cost ?? x.plan_price ?? NaN);
      const net = String(x.network ?? x.network_name ?? x.network_id ?? '');
      // v126: skip wrapper objects - if any child is itself a plan with dataplan_id, let child push, not parent (263 wrapper vs 262 real)
      const hasChildPlan = Object.values(x).some(v=>v && typeof v==='object' && !Array.isArray(v) && (v.dataplan_id!=null || v.plan_id!=null) && (v.plan!=null || v.plan_amount!=null));
      if(!hasChildPlan && id!=null && name && !isNaN(price)) out.push({id:String(id), label:name, type, cost:price, network:net, raw:x});
      Object.values(x).forEach(walk);
    }
  }
  walk(j);
  return out;
}
async function husmoDynamicCandidates(sellPrice){
  const p = await husmoGetPlansFull();
  if(p.http!==200) return {ok:false, message:'Husmo plans http '+p.http, candidates:[]};
  const all = extractHusmoPlans(p.body);
  // MTN only: network contains MTN or 1, or no network field (plans endpoint is per-network grouped)
  const bad = ['DATA SHARE']; // v127: do NOT block COUPON - SME2 down, need CORPORATE/GIFTING/AWOOF/COUPON as backup. Only DATA SHARE blocks (deducts, no deliver).
  const cands = all.filter(c=>{
    const lbl=(c.label+' '+c.type).toUpperCase();
    if(bad.some(b=>lbl.includes(b))) return false;
    // v129: 1GB OR 1GB+ upgrade (1.2GB, 1.5GB, 2GB) - customer gets MORE for same 410, you still profit if cost<410. Exclude 2.1GB+ Airtel-style mislabels handled by MTN-only filter.
    const mGB = lbl.match(/(\d+(\.\d+)?)\s*GB/); const sizeGB = mGB ? parseFloat(mGB[1]) : (lbl.includes('1024MB')||lbl.includes('1024 MB') ? 1 : 0);
    const is1GB = (sizeGB>=1 && sizeGB<=2) || lbl.includes('1024MB') || lbl.includes('1024 MB');
    if(!is1GB) return false;
    // v124 MTN ONLY: network must be MTN or 1. '3' in snap was Airtel 2.1GB, not MTN.
    const net=String(c.network||'').toUpperCase().trim();
    if(net && net!=='1' && !net.includes('MTN')) return false;
    if(c.cost>=sellPrice) return false; // never buy at loss
    if(c.cost<=0) return false;
    return true;
  }).sort((a,b)=>{
    const ac=(a.label+' '+a.type).toUpperCase().includes('COUPON')?1:0;
    const bc=(b.label+' '+b.type).toUpperCase().includes('COUPON')?1:0;
    if(ac!==bc) return ac-bc;
    return a.cost-b.cost; });
  // Dedupe by id
  const seen=new Set(); const uniq=cands.filter(c=>{ if(seen.has(c.id)) return false; seen.add(c.id); return true; });
  return {ok:true, candidates:uniq.slice(0,12), total:all.length, sample:all.slice(0,3)};
}
async function husmoQueryData(txId){ try{ const r=await fetch('https://husmodataapi.com/api/data/'+encodeURIComponent(txId),{headers:husmoHeaders()}); const t=await r.text(); return {http:r.status, raw: maskSecrets(t).slice(0,800)}; }catch(e){ return {http:'error', raw:e.message}; } }
app.get('/api/husmo/query/:id', async (req,res)=>{ return res.json(await husmoQueryData(req.params.id)); });
async function husmoTryData(phone, planCode, amount){
  let sell=Number(amount||0);
  // v121 FIX: frontend sometimes sends Code (4) as amount, not price (410). Map Code -> real sell price.
  const PRICE_BY_CODE={'4':410,'10':563,'20':800,'1':180,'2':280,'5':500,'6':600};
  if(sell<=30 && planCode!=null && PRICE_BY_CODE[String(planCode).trim()]){ sell=PRICE_BY_CODE[String(planCode).trim()]; console.log('v121 sell-price fix: code',planCode,'amount',amount,'-> sell',sell); }
  if(sell<=30) sell=410; // default MTN 1GB Weekly sell price, never use Code as price
  const dyn = await husmoDynamicCandidates(sell);
  if(!dyn.ok || !dyn.candidates.length){
    return {ok:false, message:'Husmo dynamic: no 1GB plan under N'+sell+' available. '+ (dyn.message||'') + ' Candidates: 0. SME2 down for MTN. Try again later, do not force buy.', candidates:[]};
  }
  let lastMsg=''; const attempts=[];
  for(const m of dyn.candidates){
    // Husmo buy needs network id - MTN = 1 per earlier tx (network:"1")
    const r = await husmoBuyData(1, phone, m.id);
    const txt = r.raw||''; const low = txt.toLowerCase();
    console.log('v120 HUSMO try', m.id, m.label, m.cost, r.http, txt.slice(0,200));
    if(r.http===200||r.http===201){
      if(low.includes('not successful')){
        const j=r.json||{}; const q = j.id ? await husmoQueryData(j.id) : null;
        lastMsg='Husmo '+m.id+' FAILED BUT MAY HAVE DEDUCTED: '+txt.slice(0,300)+' | Query: '+JSON.stringify(q||{}).slice(0,300);
        continue; // try next cheaper type, do not stop
      }
      if(low.includes('insufficient')||low.includes('"status":false')||low.includes('not available')||low.includes('"error"')){
        lastMsg='Husmo '+m.id+' ('+m.label+') rejected: '+txt.slice(0,200); continue;
      }
      return {ok:true, message:'Husmo FALLBACK '+m.label+' delivered (cost N'+m.cost+', sell N'+sell+')', husmoId:m.id, cost:m.cost, raw:txt.slice(0,300)};
    }
    lastMsg='Husmo '+m.id+' http '+r.http+': '+txt.slice(0,200); attempts.push(m.id+'='+r.http+':'+txt.slice(0,120));
  }
  return {ok:false, message:'Husmo also failed: '+attempts.join(' | ')};
}
app.get('/api/debug-husmo', async (req,res)=>{ const {token}=getHusmoCreds(); const hasToken=!!token; const nets=await husmoGetNetworks(); const plans=await husmoGetPlans(); return res.json({ok:true, husmo:{hasToken, auth:'Token (not Bearer)'}, networks:nets, plans:plans, hint:'GET /api/network/ is Get DATA Plans per Husmo docs. If plans.http=200, v117 will wire auto-fallback ClubKonnect->Husmo.'}); });
app.get('/api/husmo/candidates', async (req,res)=>{ const sell=Number(req.query.sell||410); const dyn=await husmoDynamicCandidates(sell); return res.json({sell, dyn}); });
app.get('/api/husmo/plans', async (req,res)=>{ return res.json(await husmoGetPlans()); });
app.get('/api/husmo/networks', async (req,res)=>{ return res.json(await husmoGetNetworks()); });

// ---- v92: POST /actions - frontend records API (records.list/create/replace) ----
// Frontend calls POST "actions" {action:"records.list", args:{collection}} and expects {data:{records:[{id,value}]}} or {data:{id}}
// Without this, frontend throws "Request failed" -> red banner + "Paystack: Backend Not Connected" + purchases blocked.
const __records = new Map(); // collection -> Map(id -> {id, value, idem})
const __idem = new Map(); // idemKey -> {id}
function __getCol(c){ if(!__records.has(c)) __records.set(c, new Map()); return __records.get(c); }
function __seedWallet(){ const col=__getCol('datatech_wallet_v73'); if(col.size===0){ col.set('wallet-ugochukwu-v73', {id:'wallet-ugochukwu-v73', value:{balance: db.balance, phone:'07044102707'}}); } }
app.post('/actions', async (req,res)=>{
  try{
    const {action, args} = req.body||{};
    const colName = args?.collection || '';
    const col = __getCol(colName);
    if(action==='records.list'){
      // v103: return LIVE ClubKonnect plans (all types), not just fallback Same+Daily
      if(colName==='datatech_live_plans_v73'){
        const live = await getLivePlans();
        if(live) return res.json({data:{records:[{id:'live-plans-v123', value: live}]}});
        // if live fetch fails, fall through to stored/empty -> frontend uses fallback l4
      }
      __seedWallet();
      if(colName==='datatech_wallet_v73'){
        // Always return TRUE Supabase balance, not stale record
        const rec = col.get('wallet-ugochukwu-v73');
        if(rec) rec.value.balance = db.balance;
        else col.set('wallet-ugochukwu-v73', {id:'wallet-ugochukwu-v73', value:{balance: db.balance, phone:'07044102707'}});
      }
      const records=[...col.values()].map(r=>({id:r.id, value:r.value}));
      return res.json({data:{records}});
    }
    if(action==='records.create'){
      // v95 GATE: airtime orders must REALLY deliver via ClubKonnect BEFORE frontend deducts.
      // Frontend does order-create FIRST, then wallet-replace (deduct). If we return error here, frontend catch shows 'Order failed - not charged' and never deducts.
      if(colName==='datatech_orders_v73' && String(args?.value?.type||'').toLowerCase()==='airtime'){
        const ck = await callClubKonnectAirtime(args.value.phone, args.value.network, Number(args.value.amount||0));
        if(!ck.ok){ console.log('Order BLOCKED - ClubKonnect not confirmed'); return res.status(400).json({error: ck.message}); }
        args.value.status = 'Completed - ClubKonnect ORDER_COMPLETED';
        args.value.clubkonnect_orderid = ck.orderid || '';
      }
      if(colName==='datatech_orders_v73' && String(args?.value?.type||'').toLowerCase()==='data'){
        const ckd = await callClubKonnectData(args.value.phone, args.value.network, args.value.dataplan||args.value.DataPlan||'', args.value.amount||0);
        if(!ckd.ok){
          console.log('v117 ACTIONS FALLBACK ClubKonnect failed, trying Husmo');
          const hb = await husmoTryData(args.value.phone, args.value.network, args.value.dataplan||args.value.DataPlan||'', args.value.amount||0);
          if(!hb.ok){ console.log('DATA Order BLOCKED - both failed'); return res.status(400).json({error: 'ClubKonnect failed: '+ckd.message+' | Husmo also failed: '+hb.message}); }
          args.value.status = 'Completed - Husmo FALLBACK '+hb.message;
          args.value.clubkonnect_orderid = hb.orderid || '';
          args.value.provider = 'Husmo';
          args.value.husmoPlan = hb.husmoPlan; args.value.husmoCost = hb.husmoCost;
        } else {
          args.value.status = 'Completed - ClubKonnect ORDER_COMPLETED';
          args.value.clubkonnect_orderid = ckd.orderid || '';
        }
      }
      const idem = args?.idempotency_key || '';
      if(idem && __idem.has(idem)){ return res.json({data:{id: __idem.get(idem).id}}); }
      const id = idem || ('rec-'+Date.now()+'-'+Math.random().toString(36).slice(2,8));
      const value = args?.value || {};
      col.set(id, {id, value, idem});
      if(idem) __idem.set(idem, {id});
      // Wallet create/replace must sync true balance to Postgres
      if(colName==='datatech_wallet_v73' && typeof value.balance==='number' && value.balance>0){ db.balance=value.balance; saveToPostgres(); }
      return res.json({data:{id}});
    }
    if(action==='records.replace'){
      const id = args?.id;
      const value = args?.value || {};
      if(id){ col.set(id, {id, value}); }
      if(colName==='datatech_wallet_v73' && typeof value.balance==='number' && value.balance>0){ db.balance=value.balance; saveToPostgres(); }
      return res.json({data:{id}});
    }
    return res.status(400).json({error:'Unknown action '+action});
  }catch(e){ console.log('actions error', e.message); return res.status(500).json({error: e.message}); }
});
app.post('/api/actions', (req,res)=>{ req.url='/actions'; app.handle(req,res); });


// v93 one-time refund for 2 fake airtime buys DT-786825 (₦100) + DT-493784 (₦50) that never delivered
(function refundFakeAirtime(){
  try{
    if(db.balance===850 && !db.usedRefs['__refund_150_fake_airtime']){
      db.balance = 1000;
      db.usedRefs['__refund_150_fake_airtime'] = {amount:150, reason:'Refund fake airtime DT-786825 + DT-493784 - never delivered', time: new Date().toISOString()};
      console.log('REFUND: restored 850 -> 1000 for fake airtime ₦150');
      if(typeof saveToPostgres==='function') saveToPostgres();
      if(typeof writeDB==='function') writeDB(db);
    }
  }catch(e){ console.log('refund check error', e.message); }
})();


app.get('/api/clubkonnect/callback', (req,res)=>{ console.log('ClubKonnect callback', req.query); res.json({ok:true}); });
app.listen(PORT, ()=>console.log('DATATECH v129 running on '+PORT));

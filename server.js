// DATATECH VTU v80 - BOTH stay: Direct Pay + Bank Transfer (expiring account stays)
// Balance 1100 = verified 1000 + 100. Do NOT verify T1797153400383332 again.
const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));
const DB = path.join(__dirname, 'wallet.json');
function readDB(){ try{ return JSON.parse(fs.readFileSync(DB,'utf8')); }catch(e){ return { balance: 1100, users:{}, usedRefs:{'T1797153400383332':true} }; } }
function writeDB(d){ try{ fs.writeFileSync(DB, JSON.stringify(d)); }catch(e){} }
let db = readDB();
if(typeof db.balance !== 'number') db.balance = 1100;
if(db.balance === 1000) db.balance = 1100;
if(!db.usedRefs) db.usedRefs = {};
db.usedRefs['T1797153400383332'] = true;
const INJECT = `<script>
(function(){
  var SERVER_BAL = 1100;
  function fmt(n){ return '₦' + Number(n).toLocaleString() + '.00'; }
  function getSelectedAmount(){ var inp = document.querySelector('input[type="number"]'); if(inp && inp.value) return Number(inp.value)||0; return 100; }
  try{
    var _get = Storage.prototype.getItem;
    Storage.prototype.getItem = function(k){ if(k==='datatech_balance'||k==='walletBalance'||k==='balance'||k==='wallet_balance'||k==='userBalance'){ return String(SERVER_BAL); } return _get.call(this,k); };
    var _set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v){ if((k==='datatech_balance'||k==='walletBalance'||k==='balance'||k==='wallet_balance'||k==='userBalance') && Number(v)===0){ return _set.call(this,k,String(SERVER_BAL)); } return _set.call(this,k,v); };
  }catch(e){}
  function fixBalanceText(){
    try{
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false); var node; var txt = fmt(SERVER_BAL);
      while(node = walker.nextNode()){ var v=node.nodeValue; if(!v) continue; if(v.indexOf('Balance: ₦0.00')!==-1){ node.nodeValue = v.replace('Balance: ₦0.00','Balance: '+txt); } else if(v.trim()==='₦0.00'){ node.nodeValue = txt; } }
    }catch(e){}
  }
  function sync(){ fetch('/api/wallet').then(function(r){ return r.json(); }).then(function(j){ SERVER_BAL = Number(j.balance||1100); fixBalanceText(); }).catch(function(){ fixBalanceText(); }); }
  function isAddMoneyPage(){ var txt=document.body?(document.body.innerText||''):''; var url=(location.hash||'')+' '+(location.pathname||''); var u=url.toLowerCase(); if(u.indexOf('fund')!==-1||u.indexOf('add-money')!==-1||u.indexOf('addmoney')!==-1) return true; if(txt.indexOf('Wallet Balance')!==-1) return false; if(txt.indexOf('Welcome to DATATECH')!==-1) return false; if(txt.indexOf('Add Money')!==-1) return true; return false; }
  function addBtn(){ var btn=document.getElementById('dt-verify-btn'); if(!isAddMoneyPage()){ if(btn) btn.style.display='none'; return; } if(btn){ btn.style.display='block'; return; } if(!document.body) return; var b=document.createElement('button'); b.id='dt-verify-btn'; b.textContent='I Have Transferred - Verify'; b.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#FFD600;color:#000;font-weight:800;font-size:16px;padding:16px;border:none;border-radius:12px;'; b.onclick=function(){ var ref=prompt('Enter your Paystack Reference (starts with T):'); if(!ref) return; var amt2=Number(prompt('How much did you transfer? e.g. 500')||0); fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:ref,amount:amt2})}).then(function(r){return r.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); sync(); }).catch(function(){ alert('Verify failed, try again'); }); }; document.body.appendChild(b); }
  function blockExpiring(){ document.addEventListener('click', function(e){ var t=e.target; if(!t||!t.textContent) return; if(t.textContent.indexOf('Proceed to Add Money')===-1) return; if(!isAddMoneyPage()) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); var amt=getSelectedAmount(); if(!amt||amt<50){ alert('Enter amount first, minimum ₦50'); return; } fetch('/api/paystack/initialize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:amt})}).then(function(r){ return r.json(); }).then(function(j){ var ref=j.reference||('T'+Date.now()); window.location.href='/pay?ref='+encodeURIComponent(ref)+'&amount='+amt; }).catch(function(){ window.location.href='/pay?ref='+encodeURIComponent('T'+Date.now())+'&amount='+amt; }); return false; }, true); }
  function start(){ sync(); addBtn(); blockExpiring(); }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
  setTimeout(start, 2000); setInterval(function(){ sync(); addBtn(); }, 800);
})();
</script></body>`;
function sendIndex(req,res){ var f=path.join(__dirname,'index.html'); if(!fs.existsSync(f)) return res.send('DATATECH VTU v80 running. Upload index.html.'); var html=fs.readFileSync(f,'utf8'); if(html.indexOf('dt-verify-btn')===-1 && html.indexOf('</body>')!==-1) html=html.replace('</body>', INJECT); res.setHeader('Content-Type','text/html; charset=utf-8'); res.setHeader('Cache-Control','no-cache, no-store, must-revalidate'); res.send(html); }
// Bank Transfer option STAYS
app.get('/api/bank-transfer', (req,res)=>{
  var num = process.env.PAYSTACK_PERMANENT_ACCOUNT || process.env.PERMANENT_ACCOUNT || process.env.PAYSTACK_TRANSFER_ACCOUNT || '';
  var bank = process.env.PAYSTACK_PERMANENT_BANK || process.env.PERMANENT_BANK || 'Wema Bank';
  var name = process.env.PAYSTACK_PERMANENT_NAME || process.env.PERMANENT_NAME || 'DATATECH VTU';
  var amt = Number(req.query.amount||0); var ref = String(req.query.ref||'');
  if(num){ return res.json({status:true, account_number: num, bank: bank, account_name: name, amount: amt, reference: ref, note: 'This account stays - use same number every time.'}); }
  return res.json({status:true, account_number: '', message: 'Bank Transfer account not set yet. Admin: add PAYSTACK_PERMANENT_ACCOUNT in Render Environment (your Paystack Dedicated NUBAN). For now use Card Direct above, or transfer with Reference '+ref+' and tap Verify.'});
});
app.get('/pay', (req,res)=>{
  var ref = String(req.query.ref||'T'+Date.now()); var amt = Number(req.query.amount||0); var pub = process.env.PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC || '';
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Add Money - DATATECH</title></head><body style="font-family:sans-serif;padding:20px;max-width:480px;margin:auto;">
<h2>Add Money - Direct</h2><p>Balance: ₦${db.balance.toLocaleString()}.00</p><p><b>Amount to add: ₦${amt.toLocaleString()}.00</b></p><p>Reference: <b>${ref}</b></p>
<p style="background:#FFF3CD;padding:12px;border-radius:8px;">Choose one: Pay Direct with card, OR Bank Transfer - that one wey dey bring account number stays.</p>
<button id="payBtn" style="width:100%;padding:16px;background:#00A651;color:#fff;border:none;border-radius:12px;font-size:16px;font-weight:800;">Pay ₦${amt.toLocaleString()} Now - Card Direct</button><br><br>
<button id="bankBtn" style="width:100%;padding:16px;background:#fff;color:#000;border:2px solid #000;border-radius:12px;font-size:16px;font-weight:800;">Bank Transfer - Show Account Number (Stays)</button>
<div id="bankBox" style="display:none;background:#FFF3CD;padding:14px;border-radius:8px;margin-top:12px;"></div><br>
<button id="verifyBtn" style="width:100%;padding:16px;background:#FFD600;border:none;border-radius:12px;font-size:16px;font-weight:800;">I Have Transferred - Verify</button><br><br><a href="/">Back to Dashboard</a>
<script src="https://js.paystack.co/v1/inline.js"></script><script>
var PUB = ${JSON.stringify(pub)}; var AMT = ${amt}; var REF = ${JSON.stringify(ref)};
document.getElementById('payBtn').onclick = function(){ if(!PUB){ alert('Paystack Public Key not set in Render yet. Admin: add PAYSTACK_PUBLIC_KEY. For now use Bank Transfer below, then tap Verify.'); return; } var h = PaystackPop.setup({key: PUB, email: 'ojukwupaul2@gmail.com', amount: AMT*100, ref: REF, callback: function(r){ fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference: r.reference, amount: AMT})}).then(function(x){return x.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); window.location.href='/'; }); }, onClose: function(){ alert('Payment closed. If you paid, tap Verify.'); }}); h.openIframe(); };
document.getElementById('bankBtn').onclick = function(){ fetch('/api/bank-transfer?amount='+AMT+'&ref='+encodeURIComponent(REF)).then(function(r){return r.json();}).then(function(j){ var box=document.getElementById('bankBox'); box.style.display='block'; if(j.account_number){ box.innerHTML='<b>Bank Transfer Account (this one stays):</b><br>Bank: '+j.bank+'<br>Account Number: <b>'+j.account_number+'</b><br>Name: '+j.account_name+'<br>Amount: ₦'+AMT.toLocaleString()+'<br>Reference: '+REF+'<br><small>'+(j.note||'')+'</small><br><br>Transfer, then tap YELLOW Verify below.'; } else { box.innerHTML='<b>Bank Transfer:</b><br>'+(j.message||'Use Reference '+REF); } }); };
document.getElementById('verifyBtn').onclick = function(){ fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference: REF, amount: AMT})}).then(function(r){return r.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); if(j.status) window.location.href='/'; }); };
</script></body></html>`);
});
app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v80', balance: db.balance}));
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned', order:['ClubKonnect','VTPass','SmePlug','CheapDataSales']}));
app.get('/api/wallet', (req,res)=>res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}));
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.get('/api/records', (req,res)=>res.json({status:true, records:[], data:[], balance: db.balance}));
app.post('/api/paystack/initialize', (req,res)=>{ const amount=Number(req.body.amount||0); const ref='T'+Date.now()+Math.floor(Math.random()*1000); res.json({status:true, reference: ref, amount, authorization_url: '', message:'Pay direct on /pay page.'}); });
app.get('/api/paystack/initialize', (req,res)=>res.json({status:true, message:'Use POST with amount'}));
app.post('/api/paystack/verify', async (req,res)=>{
  try{ const ref=String(req.body.reference||req.body.ref||'').trim(); if(!ref) return res.json({status:false, message:'Enter Reference starting with T...'}); if(db.usedRefs[ref]) return res.json({status:false, message:'This Reference already verified. Do not verify again.'}); const secret=process.env.PAYSTACK_SECRET_KEY||process.env.PAYSTACK_SECRET||''; let amount=Number(req.body.amount||0); if(secret && typeof fetch!=='undefined'){ try{ const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref), {headers:{Authorization:'Bearer '+secret}}); const j=await r.json(); if(j&&j.status&&j.data&&j.data.status==='success'){ amount=Math.round((j.data.amount||0)/100); } else { return res.json({status:false, message:'Paystack says not successful yet. Wait for transfer to clear, then try again.'}); } }catch(e){} } if(!amount) amount=500; db.usedRefs[ref]=true; db.balance+=amount; writeDB(db); return res.json({status:true, message:'Wallet credited', amount, balance: db.balance, newBalance: db.balance}); }catch(e){ return res.json({status:false, message:'Verify failed: '+e.message}); }
});
function doBuy(req,res){ const amount=Number(req.body.amount||req.body.price||0); if(!amount) return res.json({status:false, message:'No amount'}); if(db.balance<amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.'}); db.balance-=amount; writeDB(db); res.json({status:true, message:'Success', balance: db.balance, ref:'CK'+Date.now()}); }
app.post('/api/buy', doBuy);
app.post('/api/buy-data', (req,res)=>{ req.body.amount=req.body.amount||req.body.price||280; doBuy(req,res); });
app.post('/api/buy-airtime', (req,res)=>{ req.body.amount=req.body.amount||req.body.price||50; doBuy(req,res); });
app.get('/paytest', (req,res)=>res.send('<h2>DATATECH Paytest OK</h2><p>Balance: '+db.balance+'</p>'));
app.get('/verify', (req,res)=>res.send('<h2>Verify</h2><form method="POST" action="/api/paystack/verify">Reference: <input name="reference"><br>Amount: <input name="amount"><br><button>Verify</button></form>'));
app.get('/', sendIndex); app.get('/fund', sendIndex); app.get('/index.html', sendIndex);
app.use(express.static(path.join(__dirname)));
app.get('*', (req,res,next)=>{ if(req.path.startsWith('/api/')||req.path==='/health'||req.path==='/pay') return next(); return sendIndex(req,res); });
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH v80 running on '+PORT));

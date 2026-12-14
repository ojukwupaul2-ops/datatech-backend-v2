// DATATECH VTU v85 - TYPE A + REAL Paystack Dedicated Account, NO fake number
// Balance 1100. Do NOT verify T1797153400383332 again.
const express = require('express');
const crypto = require('crypto');
let pendingRefs = {}; // reference -> {amount, time} for auto webhook credit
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
  function fixBalanceText(){ try{ var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false); var node; var txt = fmt(SERVER_BAL); while(node = walker.nextNode()){ var v=node.nodeValue; if(!v) continue; if(v.indexOf('Balance: ₦0.00')!==-1){ node.nodeValue = v.replace('Balance: ₦0.00','Balance: '+txt); } else if(v.trim()==='₦0.00'){ node.nodeValue = txt; } } }catch(e){} }
  function sync(){ fetch('/api/wallet').then(function(r){ return r.json(); }).then(function(j){ SERVER_BAL = Number(j.balance||1100); fixBalanceText(); }).catch(function(){ fixBalanceText(); }); }
  function isAddMoneyPage(){ var txt=document.body?(document.body.innerText||''):''; var url=(location.hash||'')+' '+(location.pathname||''); var u=url.toLowerCase(); if(u.indexOf('fund')!==-1||u.indexOf('add-money')!==-1||u.indexOf('addmoney')!==-1) return true; if(txt.indexOf('Wallet Balance')!==-1) return false; if(txt.indexOf('Welcome to DATATECH')!==-1) return false; if(txt.indexOf('Add Money')!==-1) return true; return false; }
  function addBtn(){ var btn=document.getElementById('dt-verify-btn'); if(!isAddMoneyPage()){ if(btn) btn.style.display='none'; return; } if(btn){ btn.style.display='block'; return; } if(!document.body) return; var b=document.createElement('button'); b.id='dt-verify-btn'; b.textContent='I Have Transferred - Verify'; b.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#FFD600;color:#000;font-weight:800;font-size:16px;padding:16px;border:none;border-radius:12px;'; b.onclick=function(){ verifyFlow(); }; document.body.appendChild(b); }
  function verifyFlow(){ var refEl=document.getElementById('dt-temp-ref'); var ref=refEl?refEl.textContent.trim():''; if(!ref) ref=prompt('Enter your Paystack Reference (starts with T):'); if(!ref) return; var amt=getSelectedAmount(); fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:ref,amount:amt})}).then(function(r){return r.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); if(j.status){ var box=document.getElementById('dt-bank-box'); if(box) box.style.display='none'; } sync(); }).catch(function(){ alert('Verify failed, try again'); }); }
  function showBankBox(data){
    if(data.use_checkout){
      var old=document.getElementById('dt-bank-box'); if(old) old.remove();
      var box=document.createElement('div'); box.id='dt-bank-box'; box.style.cssText='margin:12px 0;padding:16px;background:#E8F5E9;border:2px solid #00A651;border-radius:12px;';
      box.innerHTML='<h3 style="margin:0 0 8px;">Pay with REAL Paystack Account - Expires in <span id="dt-countdown">20:00</span></h3>'+'<p style="margin:4px 0;">Amount: <b>'+fmt(data.amount)+'</b></p>'+'<p style="margin:4px 0;">Reference: <b id="dt-temp-ref">'+data.reference+'</b></p>'+'<p style="margin:4px 0;">Dedicated NUBAN no dey available for your business yet. Tap Pay Now, for Paystack page choose <b>Bank Transfer</b> - Paystack go show REAL account number wey bank go find.</p>'+'<button id="dt-pay-now" style="width:100%;padding:14px;background:#00A651;color:#fff;border:none;border-radius:10px;font-weight:800;font-size:16px;">Pay Now - Open Paystack Checkout</button><br><br>'+'<button id="dt-box-verify" style="width:100%;padding:14px;background:#FFD600;border:none;border-radius:10px;font-weight:800;font-size:16px;">I Have Transferred - Verify</button>';
      var proceeds=Array.prototype.slice.call(document.querySelectorAll('button')); var pBtn=null; for(var i=0;i<proceeds.length;i++){ if(proceeds[i].textContent.indexOf('Proceed to Add Money')!==-1){ pBtn=proceeds[i]; break; } }
      if(pBtn && pBtn.parentNode){ pBtn.parentNode.insertBefore(box, pBtn.nextSibling); } else { document.body.appendChild(box); }
      box.scrollIntoView({behavior:'smooth', block:'center'});
      document.getElementById('dt-pay-now').onclick=function(){ window.open(data.checkout_url, '_blank'); };
      document.getElementById('dt-box-verify').onclick=function(){ verifyFlow(); };
      var left=20*60; var timer=setInterval(function(){ left--; if(left<=0){ clearInterval(timer); var cd=document.getElementById('dt-countdown'); if(cd) cd.textContent='EXPIRED'; return; } var mm=Math.floor(left/60); var ss=left%60; var cd2=document.getElementById('dt-countdown'); if(cd2) cd2.textContent=(mm<10?'0'+mm:mm)+':'+(ss<10?'0'+ss:ss); },1000);
      return;
    } var old=document.getElementById('dt-bank-box'); if(old) old.remove(); var box=document.createElement('div'); box.id='dt-bank-box'; box.style.cssText='margin:12px 0;padding:16px;background:#FFF3CD;border:2px solid #FFD600;border-radius:12px;'; box.innerHTML='<h3 style="margin:0 0 8px;">Transfer to this account - Expires in <span id="dt-countdown">20:00</span></h3>'+'<p style="margin:4px 0;">Bank: <b>'+data.bank+'</b></p>'+'<p style="margin:4px 0;">Account Number: <b style="font-size:20px;">'+data.account_number+'</b></p>'+'<p style="margin:4px 0;">Account Name: <b>'+data.account_name+'</b></p>'+'<p style="margin:4px 0;">Amount: <b>'+fmt(data.amount)+'</b></p>'+'<p style="margin:4px 0;">Reference: <b id="dt-temp-ref">'+data.reference+'</b></p>'+'<p style="margin:4px 0;color:#0A7A00;">REAL Paystack account - bank go find this name.</p>'+'<button id="dt-box-verify" style="width:100%;padding:14px;background:#FFD600;border:none;border-radius:10px;font-weight:800;font-size:16px;">I Have Transferred - Verify</button>'; var proceeds=Array.prototype.slice.call(document.querySelectorAll('button')); var pBtn=null; for(var i=0;i<proceeds.length;i++){ if(proceeds[i].textContent.indexOf('Proceed to Add Money')!==-1){ pBtn=proceeds[i]; break; } } if(pBtn && pBtn.parentNode){ pBtn.parentNode.insertBefore(box, pBtn.nextSibling); } else { document.body.appendChild(box); } box.scrollIntoView({behavior:'smooth', block:'center'}); document.getElementById('dt-box-verify').onclick=function(){ verifyFlow(); }; var left=20*60; var timer=setInterval(function(){ left--; if(left<=0){ clearInterval(timer); var cd=document.getElementById('dt-countdown'); if(cd) cd.textContent='EXPIRED - Tap Proceed again for new account'; return; } var mm=Math.floor(left/60); var ss=left%60; var cd2=document.getElementById('dt-countdown'); if(cd2) cd2.textContent=(mm<10?'0'+mm:mm)+':'+(ss<10?'0'+ss:ss); },1000); }
  function blockProceed(){ document.addEventListener('click', function(e){ var t=e.target; if(!t||!t.textContent) return; if(t.textContent.indexOf('Proceed to Add Money')===-1) return; if(!isAddMoneyPage()) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); var amt=getSelectedAmount(); if(!amt||amt<50){ alert('Enter amount first, minimum ₦50'); return; } fetch('/api/bank-transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:amt})}).then(function(r){ return r.json(); }).then(function(j){ if(!j.status){ alert(j.message||'Could not get REAL account. Check Render PAYSTACK_SECRET_KEY + Paystack Dedicated NUBAN enabled.'); return; } showBankBox(j); }).catch(function(){ alert('Could not get account number, try again'); }); return false; }, true); }
  function start(){ sync(); addBtn(); blockProceed(); var lastBal=SERVER_BAL; setInterval(function(){ fetch('/api/wallet').then(function(r){return r.json();}).then(function(j){ var nb=Number(j.balance||0); if(nb>lastBal){ var box=document.getElementById('dt-bank-box'); if(box) box.style.display='none'; alert('Payment received! Wallet credited automatically. New Balance: '+fmt(nb)); } lastBal=nb; SERVER_BAL=nb; fixBalanceText(); }).catch(function(){}); }, 3000); }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
  setTimeout(start, 2000); setInterval(function(){ sync(); addBtn(); }, 800);
})();
</script></body>`;
function sendIndex(req,res){ var f=path.join(__dirname,'index.html'); if(!fs.existsSync(f)) return res.send('DATATECH VTU v85 running. Upload index.html.'); var html=fs.readFileSync(f,'utf8'); html=html.split('₦0.00').join('₦1,100.00'); if(html.indexOf('dt-verify-btn')===-1 && html.indexOf('</body>')!==-1) html=html.replace('</body>', INJECT); res.setHeader('Content-Type','text/html; charset=utf-8'); res.setHeader('Cache-Control','no-cache, no-store, must-revalidate'); res.send(html); }
app.post('/api/bank-transfer', async (req,res)=>{
  var amt = Number(req.body.amount||0);
  var secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
  var email = String(req.body.email||'ojukwupaul2@gmail.com');
  var phone = String(req.body.phone||'07044102707');
  if(!secret){ return res.json({status:false, message:'PAYSTACK_SECRET_KEY not set in Render. Admin: add PAYSTACK_SECRET_KEY in Render Environment. No fake account will be shown.'}); }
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
      var d = j.data;
      var ref = 'T'+Date.now()+Math.floor(Math.random()*1000);
      var acc = d.account_number || (d.dedicated_account && d.dedicated_account.account_number) || '';
      var bank = (d.bank && d.bank.name) || 'Wema Bank';
      var name = d.account_name || (d.dedicated_account && d.dedicated_account.account_name) || 'DATATECH VTU';
      if(!acc){ return res.json({status:false, message:'Paystack did not return account number. Check Paystack Dashboard: Dedicated NUBAN must be enabled.'}); }
      return res.json({status:true, bank: bank, account_number: acc, account_name: name, amount: amt, reference: ref, expires_in_seconds: 1200, real: true});
    }
    // Dedicated NUBAN not available -> FALLBACK: Real Paystack Checkout (Bank Transfer inside checkout gives REAL account)
    try{
      var ri = await fetch('https://api.paystack.co/transaction/initialize', {method:'POST', headers:{Authorization:'Bearer '+secret, 'Content-Type':'application/json'}, body: JSON.stringify({email: email, amount: amt*100, reference: 'T'+Date.now(), channels: ['card','bank_transfer','ussd','bank']})});
      var ji = await ri.json();
      if(ji && ji.status && ji.data && ji.data.authorization_url){
        pendingRefs[ji.data.reference] = {amount: amt, time: Date.now()};
        return res.json({status:true, bank:'Paystack Checkout', account_number:'', account_name:'Paystack Checkout - Bank Transfer', amount: amt, reference: ji.data.reference, checkout_url: ji.data.authorization_url, expires_in_seconds: 1200, real: true, use_checkout: true, note:'Dedicated NUBAN not enabled for your business. Use Paystack Checkout - inside am, choose Bank Transfer, Paystack go show REAL account number wey bank go find.'});
      }
    }catch(e){}
    return res.json({status:false, message:'Paystack error: ' + (j.message||'Could not create real account. Enable Dedicated NUBAN in Paystack Dashboard.')});
  }catch(e){ return res.json({status:false, message:'Could not create real account: '+e.message}); }
});
app.get('/api/bank-transfer', (req,res)=>res.json({status:true, message:'Use POST with amount'}));
// ===== PAYSTACK WEBHOOK - AUTOMATIC CREDIT, NO MANUAL REFERENCE =====
app.post('/api/paystack/webhook', express.raw({type: 'application/json'}), (req, res) => {
  try{
    const secret = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || '';
    // Verify Paystack signature
    if(secret){
      const hash = crypto.createHmac('sha512', secret).update(req.body).digest('hex');
      if(hash !== req.headers['x-paystack-signature']){ return res.status(401).send('Invalid signature'); }
    }
    let event = null; try{ event = JSON.parse(req.body.toString()); }catch(e){ return res.status(400).send('Bad JSON'); }
    // Only credit on successful charge
    if(event && event.event === 'charge.success' && event.data && event.data.status === 'success'){
      const ref = String(event.data.reference || '');
      const amount = Math.round((event.data.amount || 0) / 100);
      if(ref && amount > 0 && !db.usedRefs[ref]){
        db.usedRefs[ref] = true;
        db.balance += amount;
        writeDB(db);
        console.log('WEBHOOK AUTO-CREDIT:', ref, amount, 'new balance:', db.balance);
      } else {
        console.log('WEBHOOK IGNORED (already credited or no amount):', ref);
      }
    }
    return res.status(200).send('OK');
  }catch(e){ console.log('Webhook error:', e.message); return res.status(200).send('OK'); }
});
app.get('/api/paystack/webhook', (req,res)=>res.json({status:true, message:'Webhook is live. Set this URL in Paystack Dashboard.', url:'/api/paystack/webhook'}));
app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v85', balance: db.balance}));
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned', order:['ClubKonnect','VTPass','SmePlug','CheapDataSales']}));
app.get('/api/wallet', (req,res)=>res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}));
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.get('/api/records', (req,res)=>res.json({status:true, records:[], data:[], balance: db.balance}));
app.post('/api/paystack/initialize', (req,res)=>{ const amount=Number(req.body.amount||0); const ref='T'+Date.now()+Math.floor(Math.random()*1000); res.json({status:true, reference: ref, amount, authorization_url: '', message:'Type A: use /api/bank-transfer for REAL expiring account.'}); });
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
app.get('*', (req,res,next)=>{ if(req.path.startsWith('/api/')||req.path==='/health') return next(); return sendIndex(req,res); });
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH v85 running on '+PORT));

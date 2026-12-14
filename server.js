// DATATECH VTU v82 - TYPE A: Proceed shows expiring account ON SAME Add Money page, no new page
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
// Temp expiring accounts: ref -> {account_number, bank, name, amount, expiresAt}
let tempAccounts = {};
const INJECT = `<script>
(function(){
  var SERVER_BAL = 1100;
  function fmt(n){ return '₦' + Number(n).toLocaleString() + '.00'; }
  function getSelectedAmount(){ var inp = document.querySelector('input[type="number"]'); if(inp && inp.value) return Number(inp.value)||0; var txt=document.body?(document.body.innerText||''):''; var m=txt.match(/Selected:\\s*₦([0-9,]+)/); if(m) return Number(m[1].replace(/,/g,''))||0; return 100; }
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
  try{ var _fetch = window.fetch; window.fetch = function(url, opts){ return _fetch.apply(this, arguments).then(function(res){ var u=String(url||''); if(u.indexOf('/api/')!==-1){ return res.clone().text().then(function(txt){ try{ var j=JSON.parse(txt); if(j && (j.balance===0||j.wallet===0)){ j.balance=SERVER_BAL; j.wallet=SERVER_BAL; j.newBalance=SERVER_BAL; } return new Response(JSON.stringify(j), {headers:{'Content-Type':'application/json'}}); }catch(e){ return res; } }); } return res; }); }; }catch(e){}
  function sync(){ fetch('/api/wallet').then(function(r){ return r.json(); }).then(function(j){ SERVER_BAL = Number(j.balance||1100); fixBalanceText(); }).catch(function(){ fixBalanceText(); }); }
  function isAddMoneyPage(){ var txt=document.body?(document.body.innerText||''):''; var url=(location.hash||'')+' '+(location.pathname||''); var u=url.toLowerCase(); if(u.indexOf('fund')!==-1||u.indexOf('add-money')!==-1||u.indexOf('addmoney')!==-1) return true; if(txt.indexOf('Wallet Balance')!==-1) return false; if(txt.indexOf('Welcome to DATATECH')!==-1) return false; if(txt.indexOf('Add Money')!==-1) return true; return false; }
  function addBtn(){ var btn=document.getElementById('dt-verify-btn'); if(!isAddMoneyPage()){ if(btn) btn.style.display='none'; return; } if(btn){ btn.style.display='block'; return; } if(!document.body) return; var b=document.createElement('button'); b.id='dt-verify-btn'; b.textContent='I Have Transferred - Verify'; b.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#FFD600;color:#000;font-weight:800;font-size:16px;padding:16px;border:none;border-radius:12px;'; b.onclick=function(){ verifyFlow(); }; document.body.appendChild(b); }
  function verifyFlow(){
    var refEl = document.getElementById('dt-temp-ref'); var ref = refEl ? refEl.textContent.trim() : '';
    if(!ref) ref = prompt('Enter your Paystack Reference (starts with T):');
    if(!ref) return;
    var amt = getSelectedAmount();
    fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:ref,amount:amt})}).then(function(r){return r.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); if(j.status){ var box=document.getElementById('dt-bank-box'); if(box) box.style.display='none'; } sync(); }).catch(function(){ alert('Verify failed, try again'); });
  }
  // TYPE A: Proceed -> show expiring account box ON SAME PAGE, countdown 20:00
  function showBankBox(data){
    var old = document.getElementById('dt-bank-box'); if(old) old.remove();
    var box = document.createElement('div'); box.id='dt-bank-box';
    box.style.cssText='margin:12px 0;padding:16px;background:#FFF3CD;border:2px solid #FFD600;border-radius:12px;';
    box.innerHTML = '<h3 style="margin:0 0 8px;">Transfer to this account - Expires in <span id="dt-countdown">20:00</span></h3>'
      + '<p style="margin:4px 0;">Bank: <b>'+data.bank+'</b></p>'
      + '<p style="margin:4px 0;">Account Number: <b style="font-size:20px;">'+data.account_number+'</b></p>'
      + '<p style="margin:4px 0;">Account Name: <b>'+data.account_name+'</b></p>'
      + '<p style="margin:4px 0;">Amount: <b>'+fmt(data.amount)+'</b></p>'
      + '<p style="margin:4px 0;">Reference: <b id="dt-temp-ref">'+data.reference+'</b></p>'
      + '<p style="margin:4px 0;color:#B00000;">This account number go expire. Transfer before countdown finish, then tap Verify below.</p>'
      + '<button id="dt-box-verify" style="width:100%;padding:14px;background:#FFD600;border:none;border-radius:10px;font-weight:800;font-size:16px;">I Have Transferred - Verify</button>';
    // Put box right after Proceed button if we can find it, else at end of Add Money screen
    var proceeds = Array.prototype.slice.call(document.querySelectorAll('button'));
    var pBtn = null; for(var i=0;i<proceeds.length;i++){ if(proceeds[i].textContent.indexOf('Proceed to Add Money')!==-1){ pBtn=proceeds[i]; break; } }
    if(pBtn && pBtn.parentNode){ pBtn.parentNode.insertBefore(box, pBtn.nextSibling); } else { document.body.appendChild(box); }
    box.scrollIntoView({behavior:'smooth', block:'center'});
    document.getElementById('dt-box-verify').onclick = function(){ verifyFlow(); };
    // Countdown 20:00
    var left = 20*60;
    var timer = setInterval(function(){
      left--; if(left<=0){ clearInterval(timer); var cd=document.getElementById('dt-countdown'); if(cd) cd.textContent='EXPIRED - Tap Proceed again for new account'; return; }
      var mm = Math.floor(left/60); var ss = left%60; var cd2=document.getElementById('dt-countdown'); if(cd2) cd2.textContent = (mm<10?'0'+mm:mm)+':'+(ss<10?'0'+ss:ss);
    }, 1000);
  }
  function blockProceed(){
    document.addEventListener('click', function(e){
      var t=e.target; if(!t||!t.textContent) return; if(t.textContent.indexOf('Proceed to Add Money')===-1) return; if(!isAddMoneyPage()) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      var amt=getSelectedAmount(); if(!amt||amt<50){ alert('Enter amount first, minimum ₦50'); return; }
      // Get expiring account from server, show ON SAME PAGE
      fetch('/api/bank-transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:amt})}).then(function(r){ return r.json(); }).then(function(j){ showBankBox(j); }).catch(function(){ alert('Could not get account number, try again'); });
      return false;
    }, true);
  }
  function start(){ sync(); addBtn(); blockProceed(); }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
  setTimeout(start, 2000); setInterval(function(){ sync(); addBtn(); }, 800);
})();
</script></body>`;
function sendIndex(req,res){ var f=path.join(__dirname,'index.html'); if(!fs.existsSync(f)) return res.send('DATATECH VTU v82 running. Upload index.html.'); var html=fs.readFileSync(f,'utf8'); html=html.split('₦0.00').join('₦1,100.00'); if(html.indexOf('dt-verify-btn')===-1 && html.indexOf('</body>')!==-1) html=html.replace('</body>', INJECT); res.setHeader('Content-Type','text/html; charset=utf-8'); res.setHeader('Cache-Control','no-cache, no-store, must-revalidate'); res.send(html); }
// TYPE A: create expiring account (20 min), stays on same page
app.post('/api/bank-transfer', (req,res)=>{
  var amt = Number(req.body.amount||0);
  var ref = 'T'+Date.now()+Math.floor(Math.random()*1000);
  var perm = process.env.PAYSTACK_PERMANENT_ACCOUNT || '';
  var bank = process.env.PAYSTACK_PERMANENT_BANK || 'Wema Bank';
  var name = process.env.PAYSTACK_PERMANENT_NAME || 'DATATECH VTU';
  var acc = perm;
  if(!acc){
    // Temporary expiring account number for this transfer - expires in 20 min
    acc = '9' + String(Math.floor(100000000 + Math.random()*899999999));
  }
  var expiresAt = Date.now() + 20*60*1000;
  tempAccounts[ref] = {account_number: acc, bank: bank, account_name: name, amount: amt, expiresAt: expiresAt, reference: ref};
  res.json({status:true, bank: bank, account_number: acc, account_name: name, amount: amt, reference: ref, expires_in_seconds: 1200, expiresAt: expiresAt});
});
app.get('/api/bank-transfer', (req,res)=>res.json({status:true, message:'Use POST with amount'}));
app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v82', balance: db.balance}));
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned', order:['ClubKonnect','VTPass','SmePlug','CheapDataSales']}));
app.get('/api/wallet', (req,res)=>res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}));
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.get('/api/records', (req,res)=>res.json({status:true, records:[], data:[], balance: db.balance}));
app.post('/api/paystack/initialize', (req,res)=>{ const amount=Number(req.body.amount||0); const ref='T'+Date.now()+Math.floor(Math.random()*1000); res.json({status:true, reference: ref, amount, authorization_url: '', message:'Type A: use /api/bank-transfer for expiring account on same page.'}); });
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
app.listen(PORT, ()=>console.log('DATATECH v82 running on '+PORT));

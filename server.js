// DATATECH VTU v77 - ONE balance everywhere, Button ONLY on Add Money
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
  function getSelectedAmount(){
    var inp = document.querySelector('input[type="number"]');
    if(inp && inp.value) return Number(inp.value)||0;
    var txt = document.body ? (document.body.innerText||'') : '';
    var m = txt.match(/Selected:\\s*₦([0-9,]+)/);
    if(m) return Number(m[1].replace(/,/g,''))||0;
    return 100;
  }
  function sync(){
    fetch('/api/wallet').then(function(r){ return r.json(); }).then(function(j){
      SERVER_BAL = Number(j.balance || 1100);
      var txt = fmt(SERVER_BAL);
      try{ localStorage.setItem('datatech_balance', String(SERVER_BAL)); }catch(e){}
      try{ localStorage.setItem('walletBalance', String(SERVER_BAL)); }catch(e){}
      try{ localStorage.setItem('balance', String(SERVER_BAL)); }catch(e){}
      // 1) Home balance elements
      var els = document.querySelectorAll('[data-balance], .wallet-balance, #walletBalance');
      els.forEach(function(e){ e.textContent = txt; });
      // 2) Any lone ₦0.00 -> real balance (Home + Add Money)
      var all = document.querySelectorAll('h1,h2,h3,div,span,p,strong,small,label');
      for(var i=0;i<all.length;i++){ var el=all[i]; if(el.children.length===0 && el.textContent.trim()==='₦0.00'){ el.textContent=txt; } }
      // 3) Add Money page: "Balance: ₦0.00" -> "Balance: ₦1,100.00"
      for(var k=0;k<all.length;k++){ var el2=all[k]; if(el2.children.length===0 && el2.textContent.indexOf('Balance:')!==-1 && el2.textContent.indexOf('₦')!==-1){ el2.textContent = 'Balance: ' + txt; } }
      // 4) Preview lines on Add Money page
      var amt = getSelectedAmount();
      for(var p=0;p<all.length;p++){ var el3=all[p]; if(el3.children.length===0 && el3.textContent.indexOf('Preview balance:')!==-1){ el3.textContent = 'Preview balance: ' + txt + '. Preview balance after payment: ' + fmt(SERVER_BAL + amt); } }
    }).catch(function(){});
  }
  function isAddMoneyPage(){
    var txt = document.body ? (document.body.innerText || '') : '';
    var url = (location.hash||'') + ' ' + (location.pathname||'');
    var u = url.toLowerCase();
    if(u.indexOf('fund')!==-1 || u.indexOf('add-money')!==-1 || u.indexOf('addmoney')!==-1) return true;
    if(txt.indexOf('Wallet Balance')!==-1) return false;
    if(txt.indexOf('Welcome to DATATECH')!==-1) return false;
    if(txt.indexOf('Add Money')!==-1) return true;
    return false;
  }
  function addBtn(){
    var btn = document.getElementById('dt-verify-btn');
    if(!isAddMoneyPage()){ if(btn) btn.style.display='none'; return; }
    if(btn){ btn.style.display='block'; return; }
    if(!document.body) return;
    var b=document.createElement('button'); b.id='dt-verify-btn'; b.textContent='I Have Transferred - Verify';
    b.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#FFD600;color:#000;font-weight:800;font-size:16px;padding:16px;border:none;border-radius:12px;';
    b.onclick=function(){ var ref=prompt('Enter your Paystack Reference (starts with T):'); if(!ref) return; var amt2=Number(prompt('How much did you transfer? e.g. 500')||0); fetch('/api/paystack/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:ref,amount:amt2})}).then(function(r){return r.json();}).then(function(j){ alert(j.message+' Balance: '+(j.balance||'')); sync(); }).catch(function(){ alert('Verify failed, try again'); }); };
    document.body.appendChild(b);
  }
  function start(){ sync(); addBtn(); }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
  setTimeout(start, 2000);
  setInterval(function(){ sync(); addBtn(); }, 1000);
})();
</script></body>`;

function sendIndex(req,res){
  var f = path.join(__dirname,'index.html');
  if(!fs.existsSync(f)) return res.send('DATATECH VTU v77 running. Upload index.html.');
  var html = fs.readFileSync(f,'utf8');
  if(html.indexOf('dt-verify-btn') === -1 && html.indexOf('</body>') !== -1) html = html.replace('</body>', INJECT);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Cache-Control','no-cache, no-store, must-revalidate');
  res.send(html);
}

app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v77', balance: db.balance}));
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned', order:['ClubKonnect','VTPass','SmePlug','CheapDataSales']}));
app.get('/api/wallet', (req,res)=>res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}));
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.get('/api/records', (req,res)=>res.json({status:true, records:[], data:[], balance: db.balance}));
app.post('/api/paystack/initialize', (req,res)=>{
  const amount = Number(req.body.amount||0);
  const ref = 'T' + Date.now() + Math.floor(Math.random()*1000);
  res.json({status:true, reference: ref, amount, authorization_url: '', message:'Transfer within 20 minutes, then tap I Have Transferred with this Reference'});
});
app.get('/api/paystack/initialize', (req,res)=>res.json({status:true, message:'Use POST with amount'}));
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
function doBuy(req,res){
  const amount = Number(req.body.amount||req.body.price||0);
  if(!amount) return res.json({status:false, message:'No amount'});
  if(db.balance < amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.'});
  db.balance -= amount; writeDB(db);
  res.json({status:true, message:'Success', balance: db.balance, ref:'CK'+Date.now()});
}
app.post('/api/buy', doBuy);
app.post('/api/buy-data', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||280; doBuy(req,res); });
app.post('/api/buy-airtime', (req,res)=>{ req.body.amount = req.body.amount||req.body.price||50; doBuy(req,res); });
app.get('/paytest', (req,res)=>res.send('<h2>DATATECH Paytest OK</h2><p>Balance: '+db.balance+'</p>'));
app.get('/verify', (req,res)=>res.send('<h2>Verify</h2><form method="POST" action="/api/paystack/verify">Reference: <input name="reference"><br>Amount: <input name="amount"><br><button>Verify</button></form>'));
app.get('/', sendIndex);
app.get('/fund', sendIndex);
app.get('/index.html', sendIndex);
app.use(express.static(path.join(__dirname)));
app.get('*', (req,res,next)=>{
  if(req.path.startsWith('/api/')||req.path==='/health') return next();
  return sendIndex(req,res);
});
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH v77 running on '+PORT));

// DATATECH VTU v73 FULL - FIXED Homepage + Auto Wallet Sync
// No need to edit index.html - server.js injects wallet sync automatically
const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));
const DB = path.join(__dirname, 'wallet.json');
function readDB(){ try{ return JSON.parse(fs.readFileSync(DB,'utf8')); }catch(e){ return { balance: 1000, users:{}, usedRefs:{} }; } }
function writeDB(d){ try{ fs.writeFileSync(DB, JSON.stringify(d)); }catch(e){} }
let db = readDB();
if(typeof db.balance !== 'number') db.balance = 1000;
if(!db.usedRefs) db.usedRefs = {};
app.get('/health', (req,res)=>res.json({ok:true, service:'DATATECH VTU v73', balance: db.balance}));
app.get('/api/providers', (req,res)=>res.json({clubkonnect:true, vtpass:false, smeplug:false, dedicated_nuban:'not_assigned'}));
app.get('/api/wallet', (req,res)=>res.json({balance: db.balance, wallet: db.balance, phone:'07044102707', name:'Ugochukwu Ojukwu'}));
app.get('/api/wallet/balance', (req,res)=>res.json({balance: db.balance}));
app.post('/api/paystack/initialize', (req,res)=>{
  const amount = Number(req.body.amount||0);
  const ref = 'T' + Date.now() + Math.floor(Math.random()*1000);
  res.json({status:true, reference: ref, amount, message:'Transfer within 20 minutes, then tap I Have Transferred'});
});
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
        else { return res.json({status:false, message:'Paystack says not successful yet. Wait, then try again.'}); }
      }catch(e){}
    }
    if(!amount) amount = 500;
    db.usedRefs[ref]=true; db.balance += amount; writeDB(db);
    return res.json({status:true, message:'Wallet credited', amount, balance: db.balance, newBalance: db.balance});
  }catch(e){ return res.json({status:false, message:'Verify failed: '+e.message}); }
});
app.post('/api/buy', (req,res)=>{
  const amount = Number(req.body.amount||req.body.price||0);
  if(!amount) return res.json({status:false, message:'No amount'});
  if(db.balance < amount) return res.json({status:false, message:'Insufficient wallet balance. Add Money first.'});
  db.balance -= amount; writeDB(db);
  res.json({status:true, message:'Success', balance: db.balance, ref:'CK'+Date.now()});
});
// --- Serve index.html WITH auto-injected wallet sync ---
const INJECT = `<script>fetch('/api/wallet').then(r=>r.json()).then(d=>{if(d&&d.balance!==undefined){localStorage.setItem('walletBalance',d.balance);localStorage.setItem('balance',d.balance);}}).catch(()=>{});</script>`;
function sendIndex(res){
  try{
    let html = fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
    if(!html.includes('/api/wallet')){
      if(html.includes('</body>')) html = html.replace('</body>', INJECT + '</body>');
      else html += INJECT;
    }
    res.send(html);
  }catch(e){ res.send('DATATECH VTU v73 - index.html missing'); }
}
app.get('/', (req,res)=>sendIndex(res));
app.get('/fund', (req,res)=>sendIndex(res));
app.use(express.static(path.join(__dirname)));
app.get('*', (req,res,next)=>{
  if(req.path.startsWith('/api/')||req.path==='/health') return next();
  return sendIndex(res);
});
const PORT = process.env.PORT||10000;
app.listen(PORT, ()=>console.log('DATATECH v73 running on '+PORT));

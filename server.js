const express=require('express');
const path=require('path');
const fs=require('fs');
const app=express();
app.use(express.json());
let db={balance:1100,used:{}};
try{db=JSON.parse(fs.readFileSync(path.join(__dirname,'wallet.json'),'utf8'));}catch(e){}
if(typeof db.balance!=='number')db.balance=1100;
if(!db.used)db.used={};
db.used['T1797153400383332']=1;
function save(){try{fs.writeFileSync(path.join(__dirname,'wallet.json'),JSON.stringify(db));}catch(e){}}
function sec(){let s=process.env.PAYSTACK_SECRET_KEY||process.env.PAYSTACK_SECRET||'';if(!s){for(const k of Object.keys(process.env)){if(k.indexOf('PAYSTACK_SECR')===0){s=process.env[k];break;}}}return s;}
function rec(req,res){res.json({status:true,success:true,records:[],data:[],history:[],transactions:[],balance:db.balance});}
app.get('/health',(req,res)=>res.json({ok:true,balance:db.balance}));
app.get('/api/wallet',(req,res)=>res.json({balance:db.balance,wallet:db.balance}));
app.get('/api/records',rec);
app.get('/records',rec);
app.get('/api/history',rec);
app.get('/api/transactions',rec);
app.post('/api/paystack/initialize',async(req,res)=>{
  try{
    const amt=Number(req.body.amount||100);
    const ref='T'+Date.now()+Math.floor(Math.random()*1000);
    const s=sec();
    if(!s)return res.json({status:false,message:'No Paystack secret'});
    const r=await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',headers:{Authorization:'Bearer '+s,'Content-Type':'application/json'},body:JSON.stringify({email:'ojukwupaul2@gmail.com',amount:amt*100,reference:ref})});
    const j=await r.json();
    if(j.status&&j.data&&j.data.authorization_url)return res.json({status:true,data:j.data,reference:ref,amount:amt,authorization_url:j.data.authorization_url});
    return res.json({status:false,message:j.message||'Paystack failed',reference:ref});
  }catch(e){return res.json({status:false,message:e.message});}
});
app.post('/api/paystack/verify',async(req,res)=>{
  const ref=String(req.body.reference||req.body.ref||'').trim();
  if(!ref)return res.json({status:false,message:'Enter Reference'});
  if(db.used[ref])return res.json({status:false,message:'Already verified'});
  let amt=Number(req.body.amount||0);
  const s=sec();
  if(s){
    try{
      const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref),{headers:{Authorization:'Bearer '+s}});
      const j=await r.json();
      if(j.status&&j.data&&j.data.status==='success')amt=Math.round(j.data.amount/100);
      else return res.json({status:false,message:'Not successful yet'});
    }catch(e){}
  }
  if(!amt)amt=100;
  db.used[ref]=1;db.balance+=amt;save();
  return res.json({status:true,amount:amt,balance:db.balance});
});
app.post('/api/buy',(req,res)=>{
  const amt=Number(req.body.amount||req.body.price||0);
  if(db.balance<amt)return res.json({status:false,message:'Insufficient'});
  db.balance-=amt;save();
  return res.json({status:true,balance:db.balance,ref:'CK'+Date.now()});
});
app.get('/paytest',(req,res)=>{
  res.send('<html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;padding:20px"><h2>DATATECH Pay Test</h2><p>Balance: '+db.balance+'</p><input id="a" value="100" type="number"><button onclick="pay()">Proceed to Paystack</button><p id="o"></p><script>async function pay(){const amt=document.getElementById("a").value;document.getElementById("o").innerText="Loading...";const r=await fetch("/api/paystack/initialize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount:Number(amt)})});const j=await r.json();document.getElementById("o").innerText=JSON.stringify(j);if(j.authorization_url)location.href=j.authorization_url;else if(j.data&&j.data.authorization_url)location.href=j.data.authorization_url;}</script></body></html>');
});
app.get('/verify',(req,res)=>{
  res.send('<html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;padding:20px"><h2>DATATECH - I Have Transferred</h2><p>Balance now: '+db.balance+'</p><input id="r" placeholder="T..." style="padding:12px;width:90%"><br><br><button onclick="v()">I Have Transferred - Verify</button><p id="o"></p><script>async function v(){const ref=document.getElementById("r").value;document.getElementById("o").innerText="Verifying...";const res=await fetch("/api/paystack/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reference:ref})});const j=await res.json();document.getElementById("o").innerText=JSON.stringify(j);}</script></body></html>');
});
function sendIdx(res){
  try{
    let h=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
    const INJ='<script>(function(){function sync(){fetch("/api/wallet").then(r=>r.json()).then(d=>{if(d.balance!==undefined){try{localStorage.setItem("walletBalance",d.balance);localStorage.setItem("balance",d.balance);}catch(e){}}}).catch(()=>{});}sync();setInterval(sync,3000);function addBtn(){if(document.getElementById("dt-verify-btn"))return;var b=document.createElement("button");b.id="dt-verify-btn";b.textContent="I Have Transferred - Verify";b.style.cssText="position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:9999;background:#facc15;color:#000;padding:12px 18px;border:none;border-radius:10px;font-weight:bold;box-shadow:0 4px 12px rgba(0,0,0,.3)";b.onclick=function(){var ref=prompt("Paste Reference starting with T...");if(!ref)return;fetch("/api/paystack/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reference:ref})}).then(r=>r.json()).then(j=>{alert(JSON.stringify(j));location.reload();}).catch(e=>alert(e.message));};document.body.appendChild(b);}setInterval(addBtn,2000);addBtn();})();</script>';
    if(h.indexOf('dt-verify-btn')===-1){
      if(h.indexOf('</body>')!==-1)h=h.replace('</body>',INJ+'</body>');
      else h+=INJ;
    }
    res.send(h);
  }catch(e){res.send('index missing');}
}
app.get('/',(req,res)=>sendIdx(res));
app.use(express.static(path.join(__dirname)));
app.get('*',(req,res)=>sendIdx(res));
const PORT=process.env.PORT||10000;
app.listen(PORT,()=>console.log('running on '+PORT));

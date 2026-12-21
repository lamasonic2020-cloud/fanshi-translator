'use strict';
(()=>{
 const $=id=>document.getElementById(id),form=$('entry'),mail=$('mail'),pin=$('pin'),headline=$('headline'),text=$('lead'),info=$('response'),submit=$('submit'),back=$('back');
 let busy=false;
 function stage(step){
  const first=step==='first',request=step==='request';
  $('first').hidden=!first;$('second').hidden=first||request;$('ask').hidden=!request;
  mail.disabled=!first;pin.disabled=first||request;pin.value='';
  headline.textContent=first?'輸入購課信箱':request?'領取妳的金鑰':'用金鑰打開故事';
  text.textContent=first?'請使用在 Skool 購買《回訊之前》的 Email。':request?'複製下方訊息，從購買課程的 Skool 帳號私訊團隊。團隊核對本課訂單後，會在 Skool 回覆妳的個人金鑰。':'請貼上課程團隊提供的金鑰，並確認下方信箱與購買紀錄相同。';
  $('who').textContent=first?'':mail.value.trim();
  $('who').hidden=first;
  submit.textContent=first?'下一步　→':request?'我拿到金鑰了　→':'解鎖課程　→';
  back.hidden=first;$('claim').hidden=first||request;info.textContent='';
  $('actionText').value=request?'你好，我已在 Skool 購買《回訊之前》，想領取個人金鑰。我的購課 Email 是 '+mail.value.trim()+'，請協助核對這筆訂單，謝謝！':'';
  if(!first&&!request)pin.focus()
 }
 function enter(){location.replace('/api/classroom?view=play'+location.hash)}
 async function api(op,data={}){
  const r=await fetch('/api/classroom',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data}),signal:AbortSignal.timeout(20000)});
  if(r.status===429)throw 429;if(r.status===401||r.status===403)throw 401;
  if(!r.ok)throw 503;return r.json()
 }
 back.onclick=()=>{stage('first');mail.focus()};$('claim').onclick=()=>stage('request');
 $('copyMsg').onclick=async()=>{
  try{await navigator.clipboard.writeText($('actionText').value);info.textContent='訊息已複製，請貼到 Skool 私訊。網站不會自動代傳。'}
  catch{$('actionText').focus();$('actionText').select();info.textContent='請長按選取的文字來複製。'}
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  if(pin.disabled){stage('key');return}
  busy=true;submit.disabled=back.disabled=$('claim').disabled=pin.readOnly=true;
  info.textContent='確認金鑰與購課資格中…';
  try{
   const result=await api('verify',{email:mail.value.trim().toLowerCase(),code:pin.value.trim()});
   if(!result.ok)throw 401;pin.value='';mail.value='';return enter()
  }catch(e){
   pin.value='';info.textContent=e===429?'嘗試次數過多，請等 10 分鐘再試。':e===401?'信箱與金鑰無法配對，或授權已失效。請再確認，或在 Skool 私訊團隊。':'暫時無法連上驗證服務，請稍後再試。';
  }finally{busy=false;submit.disabled=back.disabled=$('claim').disabled=pin.readOnly=false}
 };
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.addEventListener('pagehide',()=>{mail.value=pin.value=$('actionText').value=''});
 api('status').then(r=>{if(r.ok)return enter();stage('first');submit.disabled=false}).catch(()=>{info.textContent='無法連上驗證服務，請重新整理再試。';mail.disabled=true});
})();

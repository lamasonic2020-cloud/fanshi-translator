'use strict';
(()=>{
 const $=id=>document.getElementById(id),form=$('entry'),mail=$('mail'),pin=$('pin'),headline=$('headline'),text=$('lead'),info=$('response'),submit=$('submit'),back=$('back'),claim=$('claim'),msg=$('actionText');
 const linkPattern=/^#open\/(FS-[A-Za-z0-9_-]{22})$/;
 const readLink=value=>{
  const prefix=location.origin+'/classroom/';
  if(!value.startsWith(prefix))return '';
  return linkPattern.exec(value.slice(prefix.length))?.[1]||''
 };
 let code=linkPattern.exec(location.hash)?.[1]||'',busy=false,mode='request';
 const bad=location.hash.startsWith('#open')&&!code;
 if(code||bad)history.replaceState({signingIn:true},'','/classroom/#chapters');
 let pending=typeof history.state?.pending==='string'?history.state.pending:'';
 const continuing=history.state?.signingIn===true;
 const forgetInvitation=()=>{code=pending='';history.replaceState(null,'',location.href)};
 const invitation=()=>code?{code}:pending?{pending}:{};
 let channel,checking=false,leaving=false;
 try{channel=new BroadcastChannel('fanshi-course-8467c790')}catch{}
 const initial=text.textContent,tip=$('tip').textContent;
 function stage(step){
  mode=step;
  const ask=step==='copy',request=step==='request',paste=step==='paste';
  text.hidden=form.hidden=$('tip').hidden=false;
  $('stayBox').hidden=request||ask;
  $('first').hidden=ask;mail.disabled=ask;$('ask').hidden=!ask;
  $('second').hidden=!paste;pin.disabled=!paste;pin.value='';
  headline.textContent=request?'申請開通':ask?'把這段話傳給我們':paste?'用專屬連結登入':'歡迎來到《回訊之前》';
  text.textContent=request?initial:ask?'請用購課的 Skool 帳號傳送。核對訂單後，我們會在同一則私訊回覆妳的專屬連結。':paste?'貼上團隊回覆的專屬連結，確認購課信箱後，就能進入第 01～14 關。':'用購買本課的 Skool 帳號 Email 登入一次，第 01～14 關都能玩。';
  submit.textContent=request?'產生開通訊息　→':ask?'複製私訊文字':'登入，進入練習　→';
  $('tip').textContent=request?tip:ask?'這段文字不會自動送出。請勿把信箱貼到社群貼文或留言。':'';
  back.hidden=request;claim.hidden=!request&&!ask;info.textContent='';
  msg.value=ask?'你好，我已在 Skool 購買《回訊之前》，想申請開通。我購買這堂課的 Skool 帳號 Email 是 '+mail.value.trim()+'，謝謝！':'';
  if(!ask&&!request)stayHint();
  if(ask)submit.focus()
 }
 function stayHint(){
  $('tip').textContent=($('stay').checked?'這個瀏覽器將保持登入 30 天。':'預設保持登入 7 天。')+'練習會自動存到這個瀏覽器。共用裝置用完請登出，專屬連結請勿轉傳。';
 }
 $('stay').onchange=stayHint;
 function enter(){leaving=true;forgetInvitation();location.replace('/api/classroom?view=play'+(location.hash||'#chapters'))}
 function recover(){
  forgetInvitation();stage('paste');submit.disabled=false;
  headline.textContent='繼續登入';
  text.textContent='不用重新申請。請重開 Skool 私訊裡的專屬連結，或在這裡貼上連結並填寫購課信箱。'
 }
 async function api(op,data={}){
  const r=await fetch('/api/classroom',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data}),signal:AbortSignal.timeout(20000)});
  if(r.status===429)throw 429;if(r.status===410)throw 410;if(r.status===401||r.status===403)throw 401;
  if(!r.ok)throw 503;return r.json()
 }
 back.onclick=()=>{forgetInvitation();stage('request');mail.focus()};
 claim.onclick=()=>{stage('paste');(mail.value?pin:mail).focus()};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||submit.disabled)return;
  if(mode==='request')return stage('copy');
  if(mode==='copy'){
   try{await navigator.clipboard.writeText(msg.value);info.textContent='已複製。請回到 Skool，把文字貼到與課程團隊的私訊。'}
   catch{msg.focus();msg.select();info.textContent='請複製選取的文字，貼到 Skool 私訊。'}
   return
  }
  const key=mode==='paste'?{code:readLink(pin.value.trim())}:invitation();
  if(!key.code&&!key.pending){info.textContent='請貼上團隊回覆的完整專屬連結。';pin.focus();return}
  busy=true;submit.disabled=back.disabled=claim.disabled=pin.readOnly=mail.readOnly=true;
  info.textContent='正在確認開通狀態…';
  try{
   const result=await api('verify',{email:mail.value.trim().toLowerCase(),...key,remember:$('stay').checked});
   if(!result.ok)throw 401;pin.value=mail.value=code='';channel?.postMessage('signed-in');return enter()
  }catch(e){
   if(e===410){recover();return}
   info.textContent=e===429?'嘗試次數過多，請等 10 分鐘再試。':e===401?'信箱與專屬連結無法配對。請確認購買本課的 Skool 帳號 Email，並使用團隊最後一次傳給妳的連結。':'暫時無法連上驗證服務，請稍後再試。';
  }finally{busy=false;submit.disabled=back.disabled=claim.disabled=pin.readOnly=mail.readOnly=false}
 };
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#open'))location.reload()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.addEventListener('pagehide',()=>{leaving=true;channel?.close();mail.value=pin.value=msg.value=code=''});
 async function resume(first=false){
  if(checking||leaving||busy)return;
  checking=true;
  try{
   const r=await api('status',{...invitation(),prepare:first&&Boolean(code)});
   if(leaving||busy)return;
   if(r.ok)return enter();
   if(!first)return;
   if(r.expired||bad||continuing&&!code&&!pending)return recover();
   if(r.pending){pending=r.pending;history.replaceState({signingIn:true,pending},'',location.href)}
   stage(code||pending?'open':'request');submit.disabled=false;
  }catch{
   if(first){headline.textContent='目前無法確認登入狀態';info.textContent='請重新整理再試，無須重新申請。'}
  }finally{checking=false}
 }
 if(channel)channel.onmessage=e=>{if(e.data==='signed-in')resume()};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
 resume(true);
})();

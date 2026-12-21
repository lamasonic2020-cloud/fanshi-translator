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
 if(code||bad)history.replaceState(null,'','/classroom/#play/0');
 const initial=text.textContent,tip=$('tip').textContent;
 function stage(step){
  mode=step;
  const ask=step==='copy',request=step==='request',paste=step==='paste';
  $('first').hidden=ask;mail.disabled=ask;$('ask').hidden=!ask;
  $('second').hidden=!paste;pin.disabled=!paste;pin.value='';
  headline.textContent=request?'申請開通':ask?'把這段話傳給我們':paste?'用專屬連結登入':'歡迎來到《回訊之前》';
  text.textContent=request?initial:ask?'請用購課的 Skool 帳號傳送。核對訂單後，我們會在同一則私訊回覆妳的專屬連結。':paste?'請貼上團隊回覆的專屬連結，並輸入妳的 Skool 購課帳號 Email。':'輸入購買本課的 Skool 帳號 Email，就能開始練習。';
  submit.textContent=request?'產生開通訊息　→':ask?'複製私訊文字':'進入故事　→';
  $('tip').textContent=request?tip:ask?'這段文字不會自動送出。請勿把信箱貼到社群貼文或留言。':'這個瀏覽器可保持登入 7 天。請保留私訊，勿轉傳連結。';
  back.hidden=request;claim.hidden=!request;info.textContent='';
  msg.value=ask?'你好，我已在 Skool 購買《回訊之前》，想申請開通。我購買這堂課的 Skool 帳號 Email 是 '+mail.value.trim()+'，謝謝！':'';
  if(ask)submit.focus()
 }
 function enter(){location.replace('/api/classroom?view=play'+location.hash)}
 async function api(op,data={}){
  const r=await fetch('/api/classroom',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data}),signal:AbortSignal.timeout(20000)});
  if(r.status===429)throw 429;if(r.status===401||r.status===403)throw 401;
  if(!r.ok)throw 503;return r.json()
 }
 back.onclick=()=>{code='';stage('request');mail.focus()};
 claim.onclick=()=>{stage('paste');(mail.value?pin:mail).focus()};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||submit.disabled)return;
  if(mode==='request')return stage('copy');
  if(mode==='copy'){
   try{await navigator.clipboard.writeText(msg.value);info.textContent='已複製。請回到 Skool，把文字貼到與課程團隊的私訊。'}
   catch{msg.focus();msg.select();info.textContent='請複製選取的文字，貼到 Skool 私訊。'}
   return
  }
  const key=mode==='paste'?readLink(pin.value.trim()):code;
  if(!key){info.textContent='請貼上團隊回覆的完整專屬連結。';pin.focus();return}
  busy=true;submit.disabled=back.disabled=claim.disabled=pin.readOnly=mail.readOnly=true;
  info.textContent='正在確認開通狀態…';
  try{
   const result=await api('verify',{email:mail.value.trim().toLowerCase(),code:key});
   if(!result.ok)throw 401;pin.value=mail.value=code='';return enter()
  }catch(e){
   info.textContent=e===429?'嘗試次數過多，請等 10 分鐘再試。':e===401?'信箱與專屬連結無法配對。請確認購買本課的 Skool 帳號 Email，並使用團隊最後一次傳給妳的連結。':'暫時無法連上驗證服務，請稍後再試。';
  }finally{busy=false;submit.disabled=back.disabled=claim.disabled=pin.readOnly=mail.readOnly=false}
 };
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#open'))location.reload()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.addEventListener('pagehide',()=>{mail.value=pin.value=msg.value=code=''});
 if(code){stage('open');submit.disabled=false;return}
 api('status').then(r=>{if(r.ok)return enter();stage('request');submit.disabled=false;if(bad)info.textContent='連結不完整。請從 Skool 私訊重新開啟完整連結。'}).catch(()=>{info.textContent='無法連上驗證服務，請重新整理再試。';mail.disabled=true});
})();

'use strict';
(()=>{
const $=s=>document.getElementById(s);
const email=$('email'),key=$('key'),msg=$('message');
let trusted=false;
function readInvite(){
 const hash=location.hash;
 if(hash)history.replaceState(null,'',location.pathname);
 return /^#pair\/([A-Za-z0-9_-]{43})$/.exec(hash)?.[1]||''
}
let invite=readInvite();
let mode='new',busy=false,timer,previous='';
const notice=(s='')=>{$('status').textContent=s;if(s)$('status').scrollIntoView({block:'nearest'})};
const labels={new:'已確認購買，開通　→',lookup:'查詢權限',renew:'確認補發，舊連結將失效',stop:'確認停用此學員'};
const errorText={invalid:'欄位資料不完整，請再次核對。',denied:'登入失敗。請確認 IG 帳號、8 位管理碼和專屬連結相符。如果手機授權已到期，請重新開啟自己的專屬連結。',session:'管理員登入已失效，請重新登入。',duplicate:'此信箱已開通。請用「查詢與管理」核對，必要時補發。',changed:'權限已更新，請先重新查詢。',limit:'嘗試次數過多，請稍後再試。',capacity:'授權資料庫已接近容量上限，請聯絡管理員。',unavailable:'無法確認操作結果。請先查詢學員權限，確認是否已生效，再決定是否重試。'};
function show(name){
 for(const section of document.querySelectorAll('section'))section.hidden=section.id!==name;
 $('logout').hidden=!['desk','done'].includes(name);
 $('lock').hidden=!trusted||$('logout').hidden;
 notice();window.scrollTo({top:0,behavior:'instant'})
}
function reset(){
 $('setup')?.reset();$('auth').reset();$('grant').reset();msg.value='';$('detail').textContent='';$('found').textContent='';previous='';$('copy').textContent='複製開通回覆'
}
function login(known=false){
 trusted=known;clearTimeout(timer);reset();show('login');$('team').textContent='課程團隊專用';
 $('pair').hidden=!invite;$('forget').hidden=!trusted;
 $('auth').hidden=!(trusted||invite);$('setup').hidden=!$('auth').hidden;
 $('loginTip').textContent=invite?'已開啟專屬連結。請輸入自己的 IG 帳號和管理碼。':trusted?'這支手機已記住。請輸入 IG 帳號和管理碼。':'第一次登入或換手機，請開啟你自己的專屬連結，或用手機相機掃描登入 QR Code。'
}
function switchMode(op){
 mode=op;notice();const lookup=op==='lookup',action=op==='renew'||op==='stop',chosen=op==='choose';
 $('openTab').setAttribute('aria-pressed',String(op==='new'));$('findTab').setAttribute('aria-pressed',String(op!=='new'));
 $('consequence').hidden=!action;
 email.readOnly=action||chosen;
 $('found').hidden=!chosen&&!action;
 $('choose').hidden=!chosen;$('go').hidden=chosen;$('cancel').hidden=!action&&!chosen;
 $('consequence').textContent=op==='stop'?'請確認上方信箱。停用後，舊連結和登入狀態都會失效。Skool 退款需另行處理。':'請確認上方信箱。補發後舊連結將失效，請將新連結傳回原購課帳號。';
 $('go').textContent=labels[op]||'查詢權限';$('go').className=op==='stop'?'danger':'primary';
 $('emailHint').textContent=op==='new'?'請核對已購買《回訊之前》，並確認是該 Skool 帳號的信箱。':op==='lookup'?'用開通時的 Email 查詢，也可以補發連結或停用。':'';
 if(!action&&!chosen)previous=''
}
function ready(result){
 invite='';trusted=Boolean(result.trusted);reset();$('team').textContent=result.name;show('desk');switchMode('new');clearTimeout(timer);
 timer=setTimeout(()=>{login(trusted);notice(errorText.session)},Math.max(0,result.until-Date.now()))
}
async function api(op,data={}){
 const r=await fetch('/api/manage',{method:'POST',cache:'no-store',credentials:'same-origin',body:JSON.stringify({op,...data}),signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json'}});
 const body=await r.json();
 if(!r.ok||!body.ok)throw Error(body.error||'unavailable');
 return body
}
async function perform(fn,waitText){
 if(busy)return;
 busy=true;
 const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);

 key.readOnly=email.readOnly=true;
 notice(waitText);
 try{await fn()}catch(e){
 if(e.message==='session')login(trusted);
 const offline=$('desk').hidden&&$('done').hidden;
 if(!$('loading').hidden)login();
 notice(errorText[e.message]|| (offline?'暫時無法連線，請稍後再試。':errorText.unavailable))
 }finally{
 busy=false;buttons.forEach(b=>b.disabled=false);
 key.readOnly=false;email.readOnly=['renew','stop','choose'].includes(mode);

 }
}
if($('setup'))$('setup').onsubmit=e=>{
 e.preventDefault();
 if(busy)return;
 const link=$('invite').value.trim(),prefix=location.origin+'/manage/#pair/';
 $('setup').reset();
 if(!link.startsWith(prefix)||!/^[a-zA-Z0-9_-]{43}$/.test(link.slice(prefix.length)))return notice('請使用自己的完整登入連結。');
 invite=link.slice(prefix.length);login();$('ig').focus()
};
$('auth').onsubmit=e=>{
 e.preventDefault();
 if(busy)return;
 if(!invite&&!trusted)return;
 const args={ig:$('ig').value.trim(),pin:key.value};
 if(invite){args.invite=invite;args.remember=$('remember').checked}
 key.value='';perform(async()=>ready(await api('login',args)),'正在驗證管理員身分…')
};
$('lock').onclick=()=>perform(async()=>{const r=await api('lock');login(r.trusted);notice('已鎖定。請輸入 IG 帳號和管理碼重新登入。')},'正在鎖定…');
$('logout').onclick=()=>perform(async()=>{invite='';try{await api('logout');login();notice('已登出。')}catch{login();notice('無法確認伺服器登出，請關閉頁面並清除本站 Cookie。')}},'正在登出…');
$('forget').onclick=$('logout').onclick;
$('openTab').onclick=()=>switchMode('new');
$('findTab').onclick=$('cancel').onclick=()=>switchMode('lookup');
$('replace').onclick=()=>switchMode('renew');
$('stop').onclick=()=>switchMode('stop');
$('next').onclick=()=>{reset();show('desk');switchMode('new')};
email.onpaste=e=>{
 if(email.readOnly)return;
 const text=e.clipboardData?.getData('text/plain')?.trim()||'';
 const matches=text.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi)||[];
 if(matches.length===1&&matches[0]!==text){e.preventDefault();email.value=matches[0];$('emailHint').textContent='已擷取一個 Email，請先確認信箱正確。'}
 else if(matches.length>1){e.preventDefault();email.value='';$('emailHint').textContent='訊息含多個 Email，請只貼要開通的信箱。'}
};
email.oninput=()=>{if(mode==='lookup')$('found').hidden=true};
$('grant').onsubmit=e=>{
 e.preventDefault();
 const op=mode,addr=email.value.trim().toLowerCase();if(!labels[op])return;
 const body=op==='lookup'?{email:addr}:{email:addr,verified:true,previous};
 perform(async()=>{
 const result=await api(op,body);
 notice();
 if(op==='lookup'){
  if(!result.active){switchMode('lookup');$('found').hidden=false;$('found').textContent='尚無有效權限。確認已購買後，請切換至「開通學員」。';return}
  previous=result.version;switchMode('choose');$('found').textContent='已開通　·　'+new Date(result.time).toLocaleDateString('zh-TW')+' 更新';return
 }
 reset();show('done');
 $('outcome').textContent={new:'已開通',renew:'已補發新連結',stop:'已停用'}[op];
 $('detail').textContent=addr+(op==='stop'?' 的課程權限已停用。Skool 退款須另行處理。':'　請確認收件帳號，並將以下文字貼回原對話。');
 $('reply').hidden=op==='stop';
 if(op!=='stop')msg.value=(op==='new'?'妳的《回訊之前》已開通！':'《回訊之前》的專屬連結已更新，舊連結已停用。')+'點下面的連結，輸入妳購買這堂課的 Skool 帳號 Email，就能開始玩。請保留這則私訊，換裝置時也能使用，別轉傳給其他人喔。\n\n'+result.link;
 },op==='lookup'?'正在查詢…':'正在更新權限，請留在此頁…')
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(msg.value);$('copy').textContent='已複製，請貼回 Skool 私訊'}catch{msg.focus();msg.select();notice('請長按選取的文字複製。')}};
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#pair/'))location.reload()});
window.addEventListener('pagehide',()=>{invite='';reset();show('loading')});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
perform(async()=>{const r=await api('status');if(r.active&&!invite)ready(r);else login(Boolean(r.trusted))},'')
})();

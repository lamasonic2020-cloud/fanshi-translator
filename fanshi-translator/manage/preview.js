'use strict';
(()=>{
const $=s=>document.getElementById(s);
const email=$('email'),key=$('key'),msg=$('message');
let trusted=false;
let mode='new',busy=false,timer,previous='';
const notice=(s='')=>{$('status').textContent=s;if(s)$('status').scrollIntoView({block:'nearest'})};
const labels={new:'已確認購買，開通　→',lookup:'查詢權限',renew:'確認補發，舊連結將失效',stop:'確認停用此學員'};
const errorText={invalid:'欄位資料不完整，請再次核對。',denied:'無法驗證身分。請確認 IG 帳號和這支手機綁定的管理員相符，或用原管理碼重新登入。',session:'管理員登入已失效，請重新登入。',duplicate:'此信箱已開通。請用「查詢與管理」核對，必要時補發。',changed:'權限已更新，請先重新查詢。',limit:'嘗試次數過多，請稍後再試。',capacity:'授權資料庫已接近容量上限，請聯絡管理員。',unavailable:'無法確認操作結果。請先查詢學員權限，確認是否已生效，再決定是否重試。'};
function show(name){
 for(const section of document.querySelectorAll('section'))section.hidden=section.id!==name;
 $('logout').hidden=!['desk','done'].includes(name);
 $('lock').hidden=!trusted||$('logout').hidden;
 notice();window.scrollTo({top:0,behavior:'instant'})
}
function reset(){
 $('auth').reset();$('grant').reset();msg.value='';$('detail').textContent='';$('found').textContent='';previous='';$('copy').textContent='預覽複製回覆'
}
function login(known=false){
 trusted=known;clearTimeout(timer);reset();show('login');$('team').textContent='課程團隊專用';
 $('pair').hidden=key.disabled=trusted;$('forget').hidden=!trusted;
 $('loginTip').textContent=trusted?'這支手機已認證。輸入自己的 IG 帳號即可登入。':'新裝置請用 IG 帳號和專屬管理碼登入。'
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
 if(!action&&!chosen)previous='';prepare()
}
function ready(result){
 trusted=Boolean(result.trusted);reset();$('team').textContent=result.name;show('desk');switchMode('new');clearTimeout(timer);
 timer=setTimeout(()=>{login(trusted);notice(errorText.session)},Math.max(0,result.until-Date.now()))
}

let simulated=false;const demoPerson='student@example.test';
function prepare(){email.value=demoPerson;email.readOnly=true;$('emailHint').textContent='示範信箱已填好，點下方按鈕就能模擬開通。';if(mode==='lookup')$('emailHint').textContent='點「查詢權限」查看剛才的操作結果。'}
$('resetDemo').onclick=()=>location.reload();
async function api(op){
 if(op==='status')return {active:true,name:'預覽',until:Date.now()+3600000};
 if(op==='lookup')return {active:simulated,version:'demo',time:Date.now()};
 if(op==='new'&&simulated)throw Error('duplicate');
 if(op==='stop'){simulated=false;return {ok:true}}
 if(op==='renew'||op==='new'){simulated=true;return {link:'【模擬連結，無法登入】'}}
 throw Error('invalid')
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
 key.readOnly=false;email.readOnly=true;prepare();

 }
}
$('auth').onsubmit=e=>{
 e.preventDefault();
 if(busy)return;
 const args={ig:$('ig').value.trim()};
 if(!trusted){args.key=key.value.trim();args.remember=$('remember').checked}
 key.value='';perform(async()=>ready(await api('login',args)),'正在驗證管理員身分…')
};
$('lock').onclick=()=>perform(async()=>{const r=await api('lock');login(r.trusted);notice('已鎖定。請輸入 IG 帳號重新登入。')},'正在鎖定…');
$('logout').onclick=()=>location.reload();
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
$('copy').textContent='預覽複製回覆';$('copy').onclick=()=>notice('正式版會複製回覆，預覽版不會寫入剪貼簿或傳送訊息。');
window.addEventListener('pagehide',()=>{reset();show('loading')});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
perform(async()=>{const r=await api('status');if(r.active)ready(r);else login(Boolean(r.trusted))},'')
})();

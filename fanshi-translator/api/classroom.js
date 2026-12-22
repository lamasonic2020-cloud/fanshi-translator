import {randomBytes,createDecipheriv,hkdfSync} from 'node:crypto';
import {buyer,origin,redeem,setSession,allow,normalize} from '../lib/buyers.mjs';
import {seal,unseal} from '../lib/boxes.mjs';
import {content} from '../lib/course-content.mjs';
// A reload may resume the invitation, never the email or access itself.
// Keep only a sealed envelope in this history entry and a short-lived HttpOnly key.
const pendingName='__Host-fanshi-pending',ttl=900;
const pendingCookie=value=>pendingName+'='+value+'; Path=/; Max-Age='+(value?ttl:0)+'; HttpOnly; Secure; SameSite=Strict';
function pendingKey(req){
 const item=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(pendingName+'='));
 const part=item?.slice(pendingName.length+1);
 return part&&/^[-_a-zA-Z0-9]{43}$/.test(part)?Buffer.from(part,'base64url'):null
}
function prepare(req,res,code){
 const key=pendingKey(req)||randomBytes(32);
 res.setHeader('Set-Cookie',pendingCookie(key.toString('base64url')));
 return seal(key,Buffer.from(JSON.stringify({code,until:Date.now()+ttl*1000})),'pending-login')
}
function restore(req,envelope){
 const key=pendingKey(req);
 if(!key||typeof envelope!=='string'||!/^[-_a-zA-Z0-9]{70,220}$/.test(envelope))return '';
 try{
  const data=JSON.parse(unseal(key,envelope,'pending-login').toString('utf8'));
  return Number.isSafeInteger(data.until)&&data.until>Date.now()&&typeof data.code==='string'&&/^FS-[-_a-zA-Z0-9]{22}$/.test(data.code)?data.code:''
 }catch{return ''}
}
function body({profile,courseKey},nonce){
 const sealed=Buffer.from(content,'base64');
 const key=hkdfSync('sha256',courseKey,'8467c790','course-content-v2',32);
 const c=createDecipheriv('aes-256-gcm',key,sealed.subarray(0,12));c.setAuthTag(sealed.subarray(-16));
 const html=Buffer.concat([c.update(sealed.subarray(12,-16)),c.final()]).toString('utf8');
 return html.replace('__PROFILE__',profile).replace('__NONCE__',nonce)
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('Vary','Cookie, Origin');res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 const deny=n=>res.status(n).json({ok:false});
 const reply=data=>res.status(200).json(data);
 try{
  if(req.method==='GET'&&req.query?.view==='play'){
   const profile=await buyer(req);
   if(!profile){res.setHeader('Location','/classroom/');return res.status(303).end()}
   const nonce=randomBytes(20).toString('base64');
   const html=body(profile,nonce);
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'`);
   return res.status(200).send(html)
  }
  if(req.method!=='POST')return deny(405);
  if(req.headers.origin!==origin)return deny(403);
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return deny(415);
  if(Number(req.headers['content-length']||0)>1024||!req.body||typeof req.body!=='object'||JSON.stringify(req.body).length>900)return deny(400);
  const {op,email,remember,pending}=req.body;
  const clear=pendingKey(req)?pendingCookie(''):null;
  if(op==='logout'){setSession(res,'',false,clear);return reply({ok:true})}
  const code=pending!==undefined?restore(req,pending):req.body.code;
  if(pending!==undefined&&!code)return op==='status'?reply({ok:false,expired:true}):deny(410);
  if(op==='status'){
   const user=await buyer(req,code);
   if(user)return reply({ok:true,profile:user.profile});
   if(req.body.prepare===true&&pending===undefined&&typeof code==='string'&&/^FS-[-_a-zA-Z0-9]{22}$/.test(code))
    return reply({ok:false,pending:prepare(req,res,code)});
   return reply({ok:false,mode:'personal'})
  }
  if(op!=='verify')return deny(400);
  if(!allow(req))return deny(429);
  const token=await redeem(normalize(email),code,remember);
  if(!token)return deny(401);
  setSession(res,token,remember,clear);
  return reply({ok:true})
 }catch{return deny(503)}
}

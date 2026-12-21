import {randomBytes,createHmac} from 'node:crypto';
import {cloud} from '../lib/cloud.mjs';
import {hash,seal,unseal} from '../lib/boxes.mjs';
import {managers,pairs} from '../lib/access-config.mjs';
import {unlockManager,deviceInvite} from '../lib/pairing.mjs';
import {origin,allow,validEmail,normalize} from '../lib/buyers.mjs';
import {issue} from '../lib/issue.mjs';
const cookie='__Host-fanshi-admin';
const trustedCookie='__Host-fanshi-device';
function setCookies(res,value='',device){
 const wrap=(name,token,ttl)=>name+'='+token+'; Path=/; Max-Age='+(token?ttl:0)+'; HttpOnly; Secure; SameSite=Strict';
 const all=[wrap(cookie,value,3600)];
 if(device!==undefined)all.push(wrap(trustedCookie,device,2592000));
 res.setHeader('Set-Cookie',all.length===1?all[0]:all)
}
function readToken(req,label){
 const v=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(label+'='))?.slice(label.length+1);
 if(!v||!/^[-_a-zA-Z0-9]{43}$/.test(v))return null;
 const raw=Buffer.from(v,'base64url');
 return v===raw.toString('base64url')?raw:null
}
const handle=s=>typeof s==='string'?s.trim().toLowerCase().replace(/^@/,''):'';
function manager(key){
 if(typeof key!=='string'||!/^FSA-[a-zA-Z0-9_-]{43}$/.test(key))return null;
 const secret=Buffer.from(key.slice(4),'base64url');
 if(secret.toString('base64url')!==key.slice(4))return null;
 const id=hash(secret),config=managers[id];
 if(!config)return null;
 const plain=unseal(secret,config.sealed,'manager:'+id);
 if(plain.length!==64)throw Error('unavailable');
 return {name:config.name,ig:unseal(secret,config.alias,'alias:'+id).toString('utf8'),writer:plain.subarray(32).toString('base64url'),master:plain.subarray(0,32)}
}
async function remembered(req){
 const raw=readToken(req,trustedCookie);if(!raw)return null;
 const did=hash(raw),box=await cloud({op:'device',did});
 if(!box.sealed)return null;
 const {key,until}=JSON.parse(unseal(raw,box.sealed,'device:'+did).toString('utf8'));
 if(!Number.isSafeInteger(until)||until<=Date.now())return null;
 const staff=manager(key);
 return staff?{did,staff,key}:null
}
async function session(req){
 const raw=readToken(req,cookie);
 if(!raw)return null;
 const sid=hash(raw),box=await cloud({op:'session',sid});
 if(!box.sealed)return null;
 const {key,until,version}=JSON.parse(unseal(raw,box.sealed,'session:'+sid).toString('utf8'));
 if(version!==2)return null;
 if(!Number.isSafeInteger(until)||until<=Date.now())return null;
 const staff=manager(key);
 return staff?{...staff,sid,until}:null
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie, Origin');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('X-Robots-Tag','noindex,nofollow');
 const fail=(error,n=400)=>res.status(n).json({ok:false,error});
 const ok=(data={})=>res.status(200).json({ok:true,...data});
 if(req.method!=='POST')return fail('invalid',405);
 if(req.headers.origin!==origin)return fail('denied',403);
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return fail('invalid',415);
 if(Number(req.headers['content-length']||0)>2048||!req.body||typeof req.body!=='object'||Array.isArray(req.body)||JSON.stringify(req.body).length>1024)return fail('invalid');
 try{
  const b=req.body,op=b.op;
  if(op==='login'){
   if(!allow(req))return fail('limit',429);
   const ig=handle(b.ig);
   if(!/^[a-z0-9._]{1,30}$/.test(ig))return fail('denied',401);
   if(Object.hasOwn(b,'key')||typeof b.pin!=='string'||!/^[0-9]{8}$/.test(b.pin))return fail('denied',401);
   const pairing=Object.hasOwn(b,'invite');
   const known=pairing?null:await remembered(req);
   const invite=pairing?b.invite:known&&deviceInvite(known.key);
   const input=await unlockManager(pairs,invite,ig,b.pin);
   const staff=manager(input);
   if(!staff||staff.ig!==ig)return fail('denied',401);
   const raw=randomBytes(32),sid=hash(raw),until=Date.now()+3600000;
   const sealed=seal(raw,Buffer.from(JSON.stringify({key:input,until,version:2})),'session:'+sid);
   const payload={op,sid,sealed,writer:staff.writer};
   let device;
   if(pairing&&b.remember===true){
    const dev=randomBytes(32),did=hash(dev),expires=Date.now()+2592000000;
    payload.device={id:did,sealed:seal(dev,Buffer.from(JSON.stringify({key:input,until:expires})),'device:'+did)};
    const old=readToken(req,trustedCookie);
    if(old)payload.old=hash(old);
    device=dev.toString('base64url')
   }else if(pairing&&readToken(req,trustedCookie))device='';
   await cloud(payload);
   setCookies(res,raw.toString('base64url'),device);
   return ok({active:true,name:staff.name,until,trusted:Boolean(known||device)})
  }
  const leave=op==='logout'||op==='lock';
  if(leave)setCookies(res,'',op==='logout'?'':undefined);
  const staff=await session(req);
  const token=readToken(req,trustedCookie);
  if(leave){
   const known=op==='logout'&&token?await remembered(req):null;
   if(staff)await cloud({op:'logout',sid:staff.sid,writer:staff.writer,did:known?.staff.ig===staff.ig?known.did:undefined});
   if(known&&staff?.ig!==known.staff.ig)await cloud({op:'logout',writer:known.staff.writer,did:known.did});
   return ok({trusted:op==='lock'&&Boolean(token)})
  }
  if(op==='status'){
   if(staff)return ok({active:true,name:staff.name,until:staff.until,trusted:Boolean(token)});
   const device=await remembered(req);
   if(token&&!device)setCookies(res,'','');
   return ok({active:false,trusted:Boolean(device)})
  }
  if(!staff)return fail('session',401);
  const email=normalize(b.email);
  if(!validEmail(email)||!/^[^\s@,，:;"<>]+@/.test(email)||/[\u0000-\u001f\u007f]/.test(email))return fail('invalid');
  const {writer,master,sid}=staff;
  const mark=(label,value)=>createHmac('sha256',master).update(label+'|'+value).digest('hex');
  const person=mark('email',email);
  const tx={op,writer,sid,person};
  if(op==='lookup'){
   const r=await cloud(tx);
   return ok({active:r.active===true,time:r.time,version:r.version})
  }
  if(!['new','renew','stop'].includes(op)||b.verified!==true)return fail('invalid');
  if(op!=='new'&&(typeof b.previous!=='string'||!/^[a-f0-9-]{36}$/i.test(b.previous)))return fail('changed',409);
  Object.assign(tx,{verified:true,previous:op==='new'?'':b.previous});
  if(op==='stop'){await cloud(tx);return ok()}
  const {id,permit,code}=issue({email,verified:true},master);
  await cloud({...tx,id,permit});
  return ok({link:origin+'/classroom/#open/'+code})
 }catch(err){
  if(['changed','duplicate','capacity'].includes(err.message))return fail(err.message,409);
  if(err.message==='session')return fail('session',401);
  return fail('unavailable',503)
 }
}

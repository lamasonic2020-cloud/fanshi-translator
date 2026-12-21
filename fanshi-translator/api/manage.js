import {randomBytes,createHmac} from 'node:crypto';
import {cloud} from '../lib/cloud.mjs';
import {hash,seal,unseal} from '../lib/boxes.mjs';
import {managers} from '../lib/access-config.mjs';
import {origin,allow,validEmail,normalize} from '../lib/buyers.mjs';
import {issue} from '../lib/issue.mjs';
const cookie='__Host-fanshi-admin';
const setCookie=(res,value='')=>res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Max-Age='+(value?3600:0)+'; HttpOnly; Secure; SameSite=Strict');
function manager(key){
 if(typeof key!=='string'||!/^FSA-[a-zA-Z0-9_-]{43}$/.test(key))return null;
 const secret=Buffer.from(key.slice(4),'base64url');
 if(secret.toString('base64url')!==key.slice(4))return null;
 const id=hash(secret),config=managers[id];
 if(!config)return null;
 const plain=unseal(secret,config.sealed,'manager:'+id);
 if(plain.length!==64)throw Error('unavailable');
 return {name:config.name,writer:plain.subarray(32).toString('base64url'),master:plain.subarray(0,32)}
}
async function session(req){
 const v=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
 if(!v||!/^[-_a-zA-Z0-9]{43}$/.test(v))return null;
 const raw=Buffer.from(v,'base64url');
 if(v!==raw.toString('base64url'))return null;
 const sid=hash(raw),box=await cloud({op:'session',sid});
 if(!box.sealed)return null;
 const {key,until}=JSON.parse(unseal(raw,box.sealed,'session:'+sid).toString('utf8'));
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
   const staff=manager(b.key);
   if(!staff)return fail('denied',401);
   const raw=randomBytes(32),sid=hash(raw),until=Date.now()+3600000;
   const sealed=seal(raw,Buffer.from(JSON.stringify({key:b.key,until})),'session:'+sid);
   await cloud({op,sid,sealed,writer:staff.writer});
   setCookie(res,raw.toString('base64url'));
   return ok({active:true,name:staff.name,until})
  }
  if(op==='logout')setCookie(res);
  const staff=await session(req);
  if(op==='logout'){
   if(staff)await cloud({op,sid:staff.sid,writer:staff.writer});
   return ok()
  }
  if(op==='status')return ok(staff?{active:true,name:staff.name,until:staff.until}:{active:false});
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
  if(!['new','renew','stop'].includes(op)||b.verified!==true||typeof b.order!=='string')return fail('invalid');
  const order=b.order.trim();
  if(order.length<3||order.length>120||/[\u0000-\u001f\u007f]/.test(order))return fail('invalid');
  if(op!=='new'&&(typeof b.previous!=='string'||!/^[a-f0-9-]{36}$/i.test(b.previous)))return fail('changed',409);
  Object.assign(tx,{proof:mark('order',order),verified:true,previous:op==='new'?'':b.previous});
  if(op==='stop'){await cloud(tx);return ok()}
  const db={},permits={};
  const result=issue({email,order,operation:'new',verified:true},master,db,permits);
  const id=db[person].id;
  await cloud({...tx,id,permit:permits[id]});
  return ok({link:origin+'/classroom/#open/'+result.code})
 }catch(err){
  if(['changed','used','duplicate','mismatch','capacity'].includes(err.message))return fail(err.message,409);
  if(err.message==='session')return fail('session',401);
  return fail('unavailable',503)
 }
}

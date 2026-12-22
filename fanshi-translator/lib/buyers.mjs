import {createHash,createHmac,randomBytes,hkdfSync,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {cloud} from './cloud.mjs';
export const origin='https://fanshi-translator.vercel.app';
export const course='8467c790';
const label='__Host-fanshi-course';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const normalize=email=>typeof email==='string'?email.trim().toLowerCase():'';
export const validEmail=email=>email.length<=254&&email.split('@')[0].length<=64&&/^[^\s@<>]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email);
export function derive(email,code){
 return Buffer.from(hkdfSync('sha256',Buffer.from(code.slice(3),'base64url'),course,'buyer-v1|'+normalize(email),32))
}
export function idFor(seed){return sha(seed)}
const readPermit=async seed=>{
 const id=idFor(seed),sealed=(await cloud({op:'read',id})).permit;
 if(typeof sealed!=='string')return null;
 const data=Buffer.from(sealed,'base64');
 const d=createDecipheriv('aes-256-gcm',seed,data.subarray(0,12));d.setAuthTag(data.subarray(-16));
 d.setAAD(Buffer.from(course+'|'+id));
 const clear=Buffer.concat([d.update(data.subarray(12,-16)),d.final()]);
 if(clear.length!==64)return null;
 return {profile:id.slice(0,32),serializationKey:clear.subarray(32),courseKey:clear.subarray(0,32)}
};
const sign=(part,k)=>createHmac('sha256',k).update('session|'+course+'|'+part).digest('base64url');
const lifetime=remember=>(remember===true?30:7)*86400;
export function setSession(res,value,remember=false,clearPending=null){
 const session=label+'='+value+'; Path=/; Max-Age='+(value?lifetime(remember):0)+'; HttpOnly; Secure; SameSite=Lax';
 res.setHeader('Set-Cookie',clearPending?[session,clearPending]:session)
}
// Only an active, verified session may recognize a repeat visit from its own invitation.
const invitationTag=(code,salt)=>createHash('sha256').update(course+'|'+salt+'|'+code).digest('base64url');
export async function redeem(email,code,remember=false){
 if(!validEmail(email)||typeof code!=='string'||!/^FS-[a-zA-Z0-9_-]{22}$/.test(code))return null;
 if(Buffer.from(code.slice(3),'base64url').toString('base64url')!==code.slice(3))return null;
 const seed=derive(email,code),who=await readPermit(seed);if(!who)return null;
 const salt=randomBytes(12).toString('base64url');
 const part=[seed.toString('base64url'),Math.floor(Date.now()/1000)+lifetime(remember),salt,invitationTag(code,salt)].join('.');
 return part+'.'+sign(part,who.serializationKey)
}
export async function buyer(req,invitation){
 const part=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(label+'='));
 const v=part?.slice(label.length+1);
 if(!v||!/^[-_a-zA-Z0-9]{43}\.\d{10}\.[-_a-zA-Z0-9]{16}(?:\.[-_a-zA-Z0-9]{43}){1,2}$/.test(v))return null;
 const parts=v.split('.'),mac=parts.pop();
 const [seed,end,salt,tag]=parts,now=Math.floor(Date.now()/1000);
 if(+end<=now||+end>now+lifetime(Boolean(tag)))return null;
 const who=await readPermit(Buffer.from(seed,'base64url'));if(!who)return null;
 const expected=sign(parts.join('.'),who.serializationKey);
 if(!timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))return null;
 if(invitation!==undefined&&(typeof invitation!=='string'||!tag||invitationTag(invitation,salt)!==tag))return null;
 return who
}
const limits=new Map();
export function allow(req){
 const now=Date.now(),raw=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'').split(',')[0];
 const id=sha(Math.floor(now/3600000)+'|'+raw);
 if(limits.size>5000)for(const [key,v] of limits)if(v.until<=now)limits.delete(key);
 const current=limits.get(id);
 if(!current||current.until<=now){if(limits.size>5000)return false;limits.set(id,{n:1,until:now+600000});return true}
 return ++current.n<=16
}

import {randomBytes,createDecipheriv,hkdfSync} from 'node:crypto';
import {buyer,origin,redeem,setSession,allow,normalize} from '../lib/buyers.mjs';
import {content} from '../lib/course-content.mjs';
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
  const {op,email,code,remember}=req.body;
  if(op==='logout'){setSession(res,'');return reply({ok:true})}
  if(op==='status'){
   const user=await buyer(req,code);
   return reply(user?{ok:true,profile:user.profile}:{ok:false,mode:'personal'})
  }
  if(op!=='verify')return deny(400);
  if(!allow(req))return deny(429);
  const token=await redeem(normalize(email),code,remember);
  if(!token)return deny(401);
  setSession(res,token,remember);
  return reply({ok:true})
 }catch{return deny(503)}
}

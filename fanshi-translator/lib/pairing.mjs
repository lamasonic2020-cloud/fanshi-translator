// The shared entry URL is unlisted. Only its digest and the sealed grant ship.
import {scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {hash,seal,unseal} from './boxes.mjs';
const stretch=promisify(scrypt);
const validPin=p=>typeof p==='string'&&/^\d{8}$/.test(p);
const validRoute=r=>typeof r==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(r)&&Buffer.from(r,'base64url').toString('base64url')===r;
const derive=(route,pin)=>stretch(route+'|'+pin,'8467c790|team-v3|'+hash(route),32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
export async function protectTeam(key,route,pin){
 if(!validPin(pin)||!validRoute(route))throw Error('invalid settings');
 const id=hash(route);
 return {id,box:seal(await derive(route,pin),Buffer.from(key),'team:'+id)}
}
const failures=new Map();
function attempt(req){
 const addr=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'').split(',')[0];
 const client=hash(addr),now=Date.now();
 if(failures.size>=4096)for(const [k,v] of failures)if(v.end<=now)failures.delete(k);
 let state=failures.get(client);
 if(!state||state.end<=now){
  if(failures.size>=4096&&!state)throw Error('limit');
  state={end:now+600000,count:0};failures.set(client,state)
 }
 if(++state.count>5)throw Error('limit');
 return ()=>failures.delete(client)
}
export async function unlockTeam(record,route,pin,req){
 if(!validRoute(route)||!validPin(pin)||hash(route)!==record.id)return null;
 const clear=attempt(req);
 const wrap=await derive(route,pin);
 try{
  const key=unseal(wrap,record.box,'team:'+record.id).toString('utf8');
  clear();return key
 }catch{return null}
}

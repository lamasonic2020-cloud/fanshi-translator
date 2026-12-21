import {createHmac,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {hash,seal,unseal} from './boxes.mjs';
const stretch=promisify(scrypt);
const validPin=p=>typeof p==='string'&&/^[0-9]{8}$/.test(p);
export const validPair=p=>typeof p==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(p)&&Buffer.from(p,'base64url').toString('base64url')===p;
export const deviceInvite=key=>createHmac('sha256',key).update('fanshi|8467c790|pair-device|v2').digest('base64url');
async function wrappingKey(invite,ig,pin){
 return stretch(invite+'|'+ig+'|'+pin,'8467c790|operator-pair-v2|'+hash(invite),32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
}
export async function pairRecords(data,handles,pin){
 if(!validPin(pin))throw Error('invalid settings');
 const out={};
 for(const {actor,key} of data.keys){
  const invite=deviceInvite(key),id=hash(invite);
  const wrap=await wrappingKey(invite,handles[actor],pin);
  out[id]=seal(wrap,Buffer.from(key),'pair:'+id)
 }
 return out
}
export async function unlockManager(records,invite,ig,pin){
 if(!validPair(invite)||!validPin(pin))return null;
 const id=hash(invite);
 if(!Object.hasOwn(records,id))return null;
 const wrap=await wrappingKey(invite,ig,pin);
 try{return unseal(wrap,records[id],'pair:'+id).toString('utf8')}catch{return null}
}

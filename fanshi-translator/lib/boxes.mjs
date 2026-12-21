import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
export const hash=x=>createHash('sha256').update(x).digest('hex');
export function seal(key,plain,context){
 const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);
 enc.setAAD(Buffer.from('8467c790|'+context));
 return Buffer.concat([iv,enc.update(plain),enc.final(),enc.getAuthTag()]).toString('base64url')
}
export function unseal(key,box,context){
 const buf=Buffer.from(box,'base64url'),dec=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12));
 dec.setAAD(Buffer.from('8467c790|'+context));dec.setAuthTag(buf.subarray(-16));
 return Buffer.concat([dec.update(buf.subarray(12,-16)),dec.final()])
}

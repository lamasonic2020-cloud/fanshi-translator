import {randomBytes,createCipheriv} from 'node:crypto';
import {course,idFor,derive,normalize,validEmail} from './buyers.mjs';
export function issue({email,verified},master){
 email=normalize(email);
 if(!validEmail(email)||verified!==true)throw Error('invalid');
 const code='FS-'+randomBytes(16).toString('base64url'),seed=derive(email,code),id=idFor(seed);
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',seed,iv);
 cipher.setAAD(Buffer.from(course+'|'+id));
 const permit=Buffer.concat([iv,cipher.update(Buffer.concat([master,randomBytes(32)])),cipher.final(),cipher.getAuthTag()]).toString('base64');
 return {code,id,permit}
}

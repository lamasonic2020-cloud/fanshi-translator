import {randomBytes,createCipheriv,createHmac} from 'node:crypto';
import {course,idFor,derive,normalize,validEmail} from './buyers.mjs';
export function issue({email,order,verified,operation},master,db,permits){
 email=normalize(email);order=typeof order==='string'?order.trim():'';
 if(!validEmail(email)||!verified||verified!==true||!['new','renew','stop'].includes(operation))throw Error('請填寫學員提供的 Email，並核對這門課的購買或退款紀錄。');
 if(order.length<3||order.length>120||/[\x00-\x1f]/.test(order))throw Error('請填入 Skool 的訂單或收據編號。');
 const mark=(label,value)=>createHmac('sha256',master).update(label+'|'+value).digest('hex');
 const person=mark('email',email),proof=mark('order',order);
 const old=db[person];
 if(operation==='new'&&old)throw Error('這個 Email 已開通。需要新連結時請選擇補發。');
 if(operation!=='new'&&(!old||old.proof!==proof||!permits[old.id]))throw Error('找不到相符的有效訂單，請檢查 Email 和訂單編號。');
 if(Object.entries(db).some(([k,v])=>k!==person&&v.proof===proof))throw Error('這筆訂單已經綁定其他 Email。');
 if(old){delete permits[old.id];delete db[person]}
 if(operation==='stop')return {operation};
 const code='FS-'+randomBytes(16).toString('base64url'),seed=derive(email,code),id=idFor(seed);
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',seed,iv);
 cipher.setAAD(Buffer.from(course+'|'+id));
 permits[id]=Buffer.concat([iv,cipher.update(Buffer.concat([master,randomBytes(32)])),cipher.final(),cipher.getAuthTag()]).toString('base64');
 db[person]={proof,id};
 return {operation,code}
}

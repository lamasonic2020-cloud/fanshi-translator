import { deployment } from './access-config.mjs';
export async function cloud(payload) {
 if(!/^AKfy[A-Za-z0-9_-]{25,140}$/.test(deployment))throw Error('unavailable');
 const signal=AbortSignal.timeout(12500);
 let r=await fetch('https://script.google.com/macros/s/'+deployment+'/exec',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,course:'8467c790'}),
  cache:'no-store',redirect:'manual',signal
 });
 if(r.status===302||r.status===303){
  const dest=new URL(r.headers.get('location'));
  if(dest.origin!=='https://script.googleusercontent.com'||dest.pathname!=='/macros/echo'||dest.username||dest.password)throw Error('unavailable');
  r=await fetch(dest,{method:'GET',cache:'no-store',redirect:'error',signal})
 }
 if(!r.ok||!/^application\/json/i.test(r.headers.get('content-type')||''))throw Error('unavailable');
 const result=await r.json();
 if(result?.ok!==true){
  const allow=new Set(['invalid','session','duplicate','mismatch','used','changed','capacity']);
  throw Error(allow.has(result?.error)?result.error:'unavailable')
 }
 return result
}

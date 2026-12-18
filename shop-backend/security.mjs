const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyStripe(raw,header,secret,now=Date.now()){
 if(!header||!secret)return false;
 const parts=header.split(',').map(x=>x.trim().split('='));
 const stamps=parts.filter(x=>x[0]==='t');
 if(stamps.length!==1||!/^\d+$/.test(stamps[0][1]))return false;
 const t=stamps[0][1];if(Math.abs(now/1000-Number(t))>300)return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const expected=hex(await crypto.subtle.sign('HMAC',key,encoder.encode(t+'.'+raw)));
 return parts.filter(x=>x[0]==='v1').some(x=>{const s=x[1]||'';if(s.length!==expected.length)return false;let diff=0;for(let i=0;i<s.length;i++)diff|=s.charCodeAt(i)^expected.charCodeAt(i);return diff===0;});
}
export function b64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
export async function signLicence(order,privateJwk){
 const payload={version:1,product:'kiwi-booth',edition:'full',licenceId:order.id,device:order.device,issuedAt:order.paid_at,mode:order.mode};
 const encoded=b64url(encoder.encode(JSON.stringify(payload)));
 const key=await crypto.subtle.importKey('jwk',JSON.parse(privateJwk),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(encoded));
 return JSON.stringify({format:'bigfun-licence-v1',payload:encoded,signature:b64url(sig)});
}

const encoder=new TextEncoder();
export function b64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
export async function signLicence(order,privateJwk){
 const payload={version:1,product:'kiwi-booth',edition:'full',licenceId:order.id,device:order.device,issuedAt:order.paid_at,mode:order.mode};
 const encoded=b64url(encoder.encode(JSON.stringify(payload)));
 const key=await crypto.subtle.importKey('jwk',JSON.parse(privateJwk),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(encoded));
 return JSON.stringify({format:'bigfun-licence-v1',payload:encoded,signature:b64url(sig)});
}

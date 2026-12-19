// Contract for a private issuer implementing the actual Kiwi-Booth activation format.
// Never generate a guessed key, embed a master key, or publish a paid configuration.

export function readLicenceBundle(value){
 if(value?.format!=='kiwi-fulfilment-v1'||typeof value.activationKey!=='string'||value.activationKey.length<1||value.activationKey.length>4096||/[\r\n\x00]/.test(value.activationKey))throw Error('Invalid activation key response');

 if(typeof value.filename!=='string'||!(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,127}$/).test(value.filename)||value.filename.includes('..'))throw Error('Invalid configuration filename');

 if(typeof value.contentBase64!=='string'||value.contentBase64.length<4||value.contentBase64.length>900000||!(/^[A-Za-z0-9+/]+={0,2}$/).test(value.contentBase64)||value.contentBase64.length%4!==0)throw Error('Invalid configuration attachment');

 try{
  atob(value.contentBase64);
 }catch{
  throw Error('Invalid configuration encoding');
 }

 return {
  format:value.format,
  activationKey:value.activationKey,
  filename:value.filename,
  contentBase64:value.contentBase64
 };
}

export async function requestLicenceBundle(issuer,order){

 const currency=order.currency??'NZD';
 const expected=currency==='USD'?15900:currency==='NZD'?38900:null;

 if(expected===null||order.product!=='kiwi'||order.status!=='paid'||!order.capture_id||order.amount_total!==expected||!['test','live'].includes(order.mode)){
  throw Error('Unverified software order');
 }

 const response=await issuer.fetch('https://kiwi-issuer.internal/issue',{
  method:'POST',
  headers:{
   'Content-Type':'application/json',
   'Idempotency-Key':order.id
  },
  body:JSON.stringify({
   orderId:order.id,
   paymentId:order.capture_id,
   mode:order.mode
  })
 });

 if(!response.ok)throw Error('Private Kiwi-Booth issuer unavailable');

 return readLicenceBundle(await response.json());
}

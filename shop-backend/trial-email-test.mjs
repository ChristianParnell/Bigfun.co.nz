// Genuine trial grant, explicitly restricted to a paid NZ$1 sandbox order.
export const trialReady=e=>e.MODE==='test'&&e.KIWI_SANDBOX_CHECKOUT==='true'&&e.KIWI_TRIAL_EMAIL_TEST==='true'&&typeof e.KIWI_TRIAL_ISSUER?.fetch==='function'&&/^[a-f0-9]{64}$/.test(e.TRIAL_ISSUER_SECRET||'')&&typeof e.TEST_EMAIL==='string'&&e.TEST_EMAIL.includes('@');
export const trialOrder=o=>o.product==='kiwi'&&o.mode==='test'&&o.price_id==='paypal-kiwi-sandbox-trial';
export function readTrialBundle(b){
 if(b?.format!=='kiwi-trial-test-v1'||!(/^[a-f0-9]{64}$/).test(b.code)||!Number.isSafeInteger(b.expires)||typeof b.recipient!=='string'||!b.recipient.includes('@'))throw Error('Invalid stored trial grant');
 return b;
}
export async function issueTrial(e,o,cryptoImpl=crypto){
 if(!trialReady(e)||!trialOrder(o)||o.status!=='paid'||o.expected_amount!==100||o.amount_total!==100||!o.capture_id)throw Error('Trial test requires verified NZ$1 sandbox capture and configured issuer');
 // A stable, dedicated test identity: one grant per test inbox, never per purchase.
 const email=e.TEST_EMAIL.trim().toLowerCase();
 const bytes=new TextEncoder().encode('bigfun-sandbox-trial-v1:'+email);
 const accountHash=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const r=await e.KIWI_TRIAL_ISSUER.fetch('https://kiwi-trial.internal/admin/grant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+e.TRIAL_ISSUER_SECRET},body:JSON.stringify({verifiedAccountHash:accountHash})});
 if(r.status===409)throw Error('Trial test identity already granted; contact administrator for recovery');
 if(r.status!==201)throw Error('Trial issuer rejected test grant: '+r.status);
 const data=await r.json();
 const b=readTrialBundle({format:'kiwi-trial-test-v1',code:data.code,expires:data.expires,recipient:e.TEST_EMAIL.trim()});
 if(b.expires<=Date.now()||b.expires>Date.now()+25*3600000)throw Error('Unexpected trial expiry');
 return b;
}

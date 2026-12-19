import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
const base={MODE:'test',KIWI_SANDBOX_CHECKOUT:'true',KIWI_ENABLED:'false',KIWI_CLIENT_VERIFIED:'false',PULSE_ENABLED:'true',NZ_SHIPPING_CENTS:'1000',PAYPAL_CLIENT_ID:'test',PAYPAL_CLIENT_SECRET:'test',PAYPAL_WEBHOOK_ID:'test',PAYPAL_MERCHANT_ID:'test',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',TEST_EMAIL:'test@example.com'};
async function catalogue(env){return (await worker.fetch(new Request('https://example.com/api/catalogue'),env)).json();}
test('sandbox preview available only in test, no actual licence issuer required',async()=>{const c=await catalogue(base);assert.equal(c.products.kiwi.available,true);assert.equal(c.products.kiwi.sandboxPreview,true);assert.equal(c.products.kiwi.amount,100);assert.equal(c.products.kiwi.shipping,0);assert.equal(c.products.pulse.available,true);});
test('live mode cannot use sandbox checkout, even with sandbox flag enabled',async()=>{const c=await catalogue({...base,MODE:'live',KIWI_ENABLED:'true'});assert.equal(c.products.kiwi.available,false);assert.equal(c.products.kiwi.sandboxPreview,undefined);assert.equal(c.products.kiwi.amount,38900);assert.equal(c.products.pulse.amount,9500);});
test('missing credentials or sandbox flag keeps preview unavailable',async()=>{assert.equal((await catalogue({...base,RESEND_API_KEY:''})).products.kiwi.available,false);assert.equal((await catalogue({...base,KIWI_SANDBOX_CHECKOUT:'false'})).products.kiwi.available,false);});

test('regular software price remains NZ$389 outside sandbox preview',async()=>{const c=await catalogue({...base,KIWI_SANDBOX_CHECKOUT:'false'});assert.equal(c.products.kiwi.amount,38900);assert.equal(c.products.pulse.amount,9500);});

test('trial opt-in without binding or secret disables sandbox software checkout',async()=>{const c=await catalogue({...base,KIWI_TRIAL_EMAIL_TEST:'true'});assert.equal(c.products.kiwi.available,false);});
test('configured genuine trial test is advertised, not in live mode',async()=>{const env={...base,KIWI_TRIAL_EMAIL_TEST:'true',TRIAL_ISSUER_SECRET:'a'.repeat(64),KIWI_TRIAL_ISSUER:{fetch(){}}};assert.equal((await catalogue(env)).products.kiwi.trialEmailTest,true);assert.equal((await catalogue({...env,MODE:'live'})).products.kiwi.trialEmailTest,undefined);});

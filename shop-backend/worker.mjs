import {signLicence,verifyStripe} from './security.mjs';
const products={pulse:{price:'PULSE_PRICE_ID',enabled:'PULSE_ENABLED'},kiwi:{price:'KIWI_PRICE_ID',enabled:'KIWI_ENABLED'}};
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const err=(message,status=400)=>json({error:message},status);
function configured(e){
 return ['test','live'].includes(e.MODE)&&new RegExp('^(sk|rk)_'+e.MODE+'_').test(e.STRIPE_SECRET_KEY||'')&&!!e.STRIPE_WEBHOOK_SECRET&&!!e.RESEND_API_KEY&&!!e.EMAIL_FROM&&(e.MODE!=='test'||!!e.TEST_EMAIL);
}
function enabled(e,k){
 const p=products[k];return !!p&&configured(e)&&e[p.enabled]==='true'&&/^price_/.test(e[p.price]||'')&&(k==='pulse'?/^shr_/.test(e.NZ_SHIPPING_RATE_ID||''):!!e.LICENCE_PRIVATE_JWK&&e.KIWI_CLIENT_VERIFIED==='true');
}
async function stripe(e,path,params){
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:'Bearer '+e.STRIPE_SECRET_KEY,'Stripe-Version':'2025-03-31.basil',...(params?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:params?new URLSearchParams(params):undefined});
 if(!r.ok)throw Error('Stripe request failed: '+r.status);return r.json();
}
async function price(e,k){
 if(!enabled(e,k))return null;
 const p=await stripe(e,'prices/'+encodeURIComponent(e[products[k].price]));
 if(!p.active||p.currency!=='nzd'||p.type!=='one_time'||p.livemode!==(e.MODE==='live')||!Number.isSafeInteger(p.unit_amount)||p.unit_amount<=0)throw Error('Invalid configured price');
 return p;
}
async function catalogue(e){
 const entries=await Promise.all(Object.keys(products).map(async k=>{try{const p=await price(e,k);return [k,{available:!!p,amount:p?.unit_amount??null}];}catch{return [k,{available:false,amount:null}];}}));
 return json({mode:e.MODE,products:Object.fromEntries(entries),trialUrl:e.TRIAL_URL||null});
}
async function checkout(req,e){
 if(req.headers.get('Origin')!==new URL(e.SITE_URL).origin)return err('Invalid origin',403);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return err('Expected JSON',415);
 const raw=await req.text();if(raw.length>2048)return err('Request too large',413);
 let data;try{data=JSON.parse(raw);}catch{return err('Invalid JSON');}
 const k=data?.product;if(!Object.hasOwn(products,k)||!enabled(e,k))return err('Product unavailable',503);
 const device=k==='kiwi'?data.device:null;
 if(k==='kiwi'&&(typeof device!=='string'||!/^[a-f0-9]{64}$/.test(device)))return err('Enter a valid device request');
 const p=await price(e,k);if(!p)return err('Product unavailable',503);
 const id=crypto.randomUUID();const site=new URL(e.SITE_URL);
 if(site.protocol!=='https:')throw Error('HTTPS site required');
 const success=new URL('/shop.html?checkout=complete',site).href;
 const cancel=new URL('/shop.html?checkout=cancelled',site).href;
 const fields={mode:'payment','line_items[0][price]':p.id,'line_items[0][quantity]':'1','payment_method_types[0]':'card',success_url:success,cancel_url:cancel,client_reference_id:id,'metadata[order_id]':id};
 if(k==='pulse'){
 const shipping=await stripe(e,'shipping_rates/'+encodeURIComponent(e.NZ_SHIPPING_RATE_ID));
 if(!shipping.active||shipping.type!=='fixed_amount'||shipping.fixed_amount.currency!=='nzd'||shipping.livemode!==(e.MODE==='live'))throw Error('Invalid shipping rate');
 fields['shipping_address_collection[allowed_countries][0]']='NZ';fields['shipping_options[0][shipping_rate]']=shipping.id;
 }
 const s=await stripe(e,'checkout/sessions',fields);
 await e.DB.prepare('INSERT INTO orders(id,session_id,product,price_id,expected_amount,device,mode) VALUES(?,?,?,?,?,?,?)').bind(id,s.id,k,p.id,p.unit_amount,device,e.MODE).run();
 return json({url:s.url});
}
async function sendOrder(e,id){
 let order=await e.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first();
 if(!order||order.status!=='paid'||order.email_sent_at)return;
 if(order.product==='kiwi'&&!order.licence_json){
 const licence=await signLicence(order,e.LICENCE_PRIVATE_JWK);
 await e.DB.prepare('UPDATE orders SET licence_json=? WHERE id=? AND licence_json IS NULL').bind(licence,id).run();
 order=await e.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first();
 }
 // A lease prevents concurrent deliveries. Resend's idempotency key handles a crash after acceptance.
 // Stop automatic retries before Resend's 24-hour idempotency window expires; investigate manually.
 const lease=await e.DB.prepare("UPDATE orders SET email_attempt_at=COALESCE(email_attempt_at,CURRENT_TIMESTAMP), tracking=tracking WHERE id=? AND email_sent_at IS NULL AND (email_attempt_at IS NULL OR email_attempt_at>datetime('now','-23 hours'))").bind(id).run();
 if(!lease.meta.changes)return;
 const recipient=e.MODE==='test'?e.TEST_EMAIL:order.email;
 const body={from:e.EMAIL_FROM,to:[recipient],subject:(e.MODE==='test'?'TEST | ':'')+'BigFun order '+id,text:'Thank you for your BigFun purchase. Order: '+id+'\nProduct: '+order.product+'\nTotal paid: NZD '+(order.amount_total/100).toFixed(2)+'\n'+(order.product==='kiwi'?'Import the attached activation file in Kiwi-Booth.':'Your order is awaiting dispatch. Contact bob@bigfun.co.nz for assistance.')};
 if(order.product==='kiwi')body.attachments=[{filename:'kiwi-booth.licence.json',content:btoa(order.licence_json)}];
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'bigfun-'+id},body:JSON.stringify(body)});
 if(!response.ok)throw Error('Email delivery request failed: '+response.status);
 const sent=await response.json();
 await e.DB.prepare("UPDATE orders SET email_id=?,email_sent_at=CURRENT_TIMESTAMP,fulfilment=CASE WHEN product='kiwi' THEN 'digital' ELSE fulfilment END WHERE id=? AND email_sent_at IS NULL").bind(sent.id,id).run();
}
async function webhook(req,e){
 const raw=await req.text();if(raw.length>1024*1024)return err('Too large',413);
 if(!await verifyStripe(raw,req.headers.get('Stripe-Signature'),e.STRIPE_WEBHOOK_SECRET))return err('Invalid signature',400);
 const event=JSON.parse(raw);
 if(event.livemode!==(e.MODE==='live'))return err('Wrong mode',400);
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(event.type))return json({received:true});
 const sid=event.data.object.id;
 const order=await e.DB.prepare('SELECT * FROM orders WHERE session_id=?').bind(sid).first();
 if(!order)return json({received:true});
 const s=await stripe(e,'checkout/sessions/'+encodeURIComponent(sid));
 if(s.livemode!==(e.MODE==='live')||s.mode!=='payment'||s.client_reference_id!==order.id||s.metadata?.order_id!==order.id||s.currency!=='nzd'||order.mode!==e.MODE)throw Error('Checkout verification mismatch');
 if(s.payment_status!=='paid'){
 if(event.type==='checkout.session.expired'||event.type==='checkout.session.async_payment_failed')await e.DB.prepare("UPDATE orders SET status=? WHERE id=? AND status='pending'").bind(event.type.endsWith('expired')?'expired':'failed',order.id).run();
 return json({received:true});
 }
 const lines=await stripe(e,'checkout/sessions/'+encodeURIComponent(sid)+'/line_items?limit=2');
 if(lines.has_more||lines.data.length!==1||lines.data[0].price.id!==order.price_id||lines.data[0].quantity!==1||s.amount_subtotal!==order.expected_amount||s.amount_total<order.expected_amount)throw Error('Order amount mismatch');
 const email=s.customer_details?.email;
 const shipping=s.collected_information?.shipping_details??s.shipping_details??null;
 if(!email||order.product==='pulse'&&!shipping?.address)throw Error('Missing customer details');
 await e.DB.prepare("UPDATE orders SET status='paid',paid_at=CURRENT_TIMESTAMP,email=?,amount_total=?,shipping_json=? WHERE id=? AND status!='paid'").bind(email,s.amount_total,shipping?JSON.stringify(shipping):null,order.id).run();
 await sendOrder(e,order.id);
 return json({received:true});
}
export default {
 async fetch(req,e){
 const url=new URL(req.url);
 try{
 if(url.pathname==='/api/catalogue'&&req.method==='GET')return await catalogue(e);
 if(url.pathname==='/api/checkout'&&req.method==='POST')return await checkout(req,e);
 if(url.pathname==='/api/webhook'&&req.method==='POST')return await webhook(req,e);
 if(url.pathname.startsWith('/api/'))return err('Not found',404);
 return e.ASSETS.fetch(req);
 }catch(error){console.error('Shop operation failed:',error.message);return err('Shop operation temporarily unavailable',503);}
 },
 async scheduled(_event,e,ctx){
 ctx.waitUntil((async()=>{const rows=await e.DB.prepare("SELECT id FROM orders WHERE status='paid' AND email_sent_at IS NULL AND (email_attempt_at IS NULL OR email_attempt_at>datetime('now','-23 hours')) LIMIT 25").all();for(const row of rows.results){try{await sendOrder(e,row.id);}catch{console.error('Order email retry failed',row.id);}}})());
 }
};

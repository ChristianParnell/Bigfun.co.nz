import {requestLicenceBundle,readLicenceBundle} from './licence-bundle.mjs';
import {trialReady,trialOrder,issueTrial,readTrialBundle} from './trial-email-test.mjs';
import {validateContact,paypalShipping,deliveryText,customerRecipient} from './order-contact.mjs';
import {ensureContacts,getContact,sendCompanyOrder} from './order-contact-db.mjs';
import {downloadTrial} from './trial-download.mjs';
import {amountValue,validateOrder,completedCapture} from './paypal.mjs';
const products={pulse:{label:'BFIO board',enabled:'PULSE_ENABLED'},kiwi:{label:'Kiwi-Booth software licence',enabled:'KIWI_ENABLED'}};
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const err=(message,status=400)=>json({error:message},status);
function base(e){if(e.MODE==='test')return 'https://api-m.sandbox.paypal.com';if(e.MODE==='live')return 'https://api-m.paypal.com';throw Error('Invalid payment mode');}
function cents(v){return /^\d{1,8}$/.test(String(v))?Number(v):null;}
function currency(e,k){return k==='kiwi'&&e.KIWI_USD_CHECKOUT==='true'?'USD':'NZD';}
function price(e,k){return k==='kiwi'?(sandboxKiwi(e)?100:(currency(e,k)==='USD'?15900:38900)):9500;}
function shipping(e,k){return k==='kiwi'?0:cents(e.NZ_SHIPPING_CENTS);}
function configured(e){return ['test','live'].includes(e.MODE)&&!!e.PAYPAL_CLIENT_ID&&!!e.PAYPAL_CLIENT_SECRET&&!!e.PAYPAL_WEBHOOK_ID&&!!e.PAYPAL_MERCHANT_ID&&!!e.RESEND_API_KEY&&!!e.EMAIL_FROM&&(e.MODE!=='test'||!!e.TEST_EMAIL);}
function sandboxKiwi(e){return e.MODE==='test'&&e.KIWI_SANDBOX_CHECKOUT==='true'&&(e.KIWI_TRIAL_EMAIL_TEST!=='true'||trialReady(e));}
function enabled(e,k){return !!products[k]&&configured(e)&&price(e,k)>0&&shipping(e,k)!==null&&(k==='kiwi'&&sandboxKiwi(e)||e[products[k].enabled]==='true'&&(k==='pulse'||!!e.KIWI_LICENCE_ISSUER&&e.KIWI_CLIENT_VERIFIED==='true'));}
function sandboxOrder(order){return order.product==='kiwi'&&order.mode==='test'&&(order.price_id==='paypal-kiwi-sandbox-preview'||trialOrder(order));}
async function auth(e){
 const r=await fetch(base(e)+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+btoa(e.PAYPAL_CLIENT_ID+':'+e.PAYPAL_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
 if(!r.ok)throw Error('PayPal authentication failed: '+r.status);return (await r.json()).access_token;
}
async function paypal(e,path,body,key){
 const token=await auth(e);
 const r=await fetch(base(e)+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation',...(key?{'PayPal-Request-Id':key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok){const error=Error('PayPal request failed: '+r.status);error.status=r.status;throw error;}return r.json();
}
function catalogue(e){return json({mode:e.MODE,products:Object.fromEntries(Object.keys(products).map(k=>[k,{available:enabled(e,k),amount:price(e,k),shipping:shipping(e,k),currency:currency(e,k),...(k==='kiwi'&&sandboxKiwi(e)?{sandboxPreview:true,trialEmailTest:trialReady(e)}:{})}])),trialUrl:'/download-trial.html'});}
async function body(req,e){
 if(req.headers.get('Origin')!==new URL(e.SITE_URL).origin||!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('Invalid origin or content type');
 const raw=await req.text();if(raw.length>8192)throw Error('Request too large');return JSON.parse(raw);
}
async function checkout(req,e){
 const data=await body(req,e);const k=data?.product;
 if(!Object.hasOwn(products,k)||!enabled(e,k))return err('Product unavailable',503);
 const {contact,error}=validateContact(data.contact,k);
 if(error)return err(error);
 await ensureContacts(e.DB);
 const device=null; // Legacy database column; no device code collected on the website.
 const id=crypto.randomUUID(),site=new URL(e.SITE_URL),amount=price(e,k),delivery=shipping(e,k);
 if(site.protocol!=='https:')throw Error('HTTPS site required');
 const orderCurrency=currency(e,k);
 const money=n=>({currency_code:orderCurrency,value:amountValue(n)});
 const request={intent:'CAPTURE',purchase_units:[{reference_id:id,custom_id:id,description:products[k].label,amount:{...money(amount+delivery),breakdown:{item_total:money(amount),shipping:money(delivery)}},items:[{name:products[k].label,unit_amount:money(amount),quantity:'1',category:k==='pulse'?'PHYSICAL_GOODS':'DIGITAL_GOODS'}]}],payment_source:{paypal:{experience_context:{brand_name:'BigFun',user_action:'PAY_NOW',shipping_preference:k==='pulse'?'SET_PROVIDED_ADDRESS':'NO_SHIPPING',return_url:new URL('/shop.html?checkout=approved',site).href,cancel_url:new URL('/shop.html?checkout=cancelled',site).href}}}};
 if(k==='pulse')request.purchase_units[0].shipping=paypalShipping(contact);
 const order=await paypal(e,'/v2/checkout/orders',request,id);
 const approval=order.links?.find(l=>['payer-action','approve'].includes(l.rel))?.href;
 if(!approval||!order.id)throw Error('Missing approval URL');
 const u=new URL(approval);if(u.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(u.hostname))throw Error('Unexpected approval URL');
 await e.DB.batch([
 e.DB.prepare('INSERT INTO paypal_orders(id,session_id,product,price_id,expected_amount,shipping_amount,device,mode,email,currency) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(id,order.id,k,k==='kiwi'&&sandboxKiwi(e)?(trialReady(e)?'paypal-kiwi-sandbox-trial':'paypal-kiwi-sandbox-preview'):'paypal-'+k,amount,delivery,device,e.MODE,contact.email,orderCurrency),
 e.DB.prepare('INSERT INTO shop_order_contacts(order_id,details_json) VALUES(?,?)').bind(id,JSON.stringify(contact))
 ]);
 return json({url:approval});
}
async function sendCustomerOrder(e,id,contact){
 let order=await e.DB.prepare('SELECT * FROM paypal_orders WHERE id=?').bind(id).first();
 if(!order||order.mode!==e.MODE||order.status!=='paid'||order.email_sent_at)return;
 const preview=sandboxOrder(order), genuineTrial=trialOrder(order);
 if(genuineTrial&&!order.licence_json){
   const grant=await issueTrial(e,order);
   await e.DB.prepare('UPDATE paypal_orders SET licence_json=? WHERE id=? AND licence_json IS NULL').bind(JSON.stringify(grant),id).run();
   order=await e.DB.prepare('SELECT * FROM paypal_orders WHERE id=?').bind(id).first();
 }
 const trial=genuineTrial?readTrialBundle(JSON.parse(order.licence_json)):null;
 if(trial&&trial.expires<=Date.now())throw Error('Stored trial code expired; administrator recovery required');
 if(order.product==='kiwi'&&!preview&&(!e.KIWI_LICENCE_ISSUER||e.KIWI_CLIENT_VERIFIED!=='true'))throw Error('Kiwi-Booth fulfilment not verified');
 if(order.product==='kiwi'&&!preview&&!order.licence_json){
 const licence=JSON.stringify(await requestLicenceBundle(e.KIWI_LICENCE_ISSUER,order));
 await e.DB.prepare('UPDATE paypal_orders SET licence_json=? WHERE id=? AND licence_json IS NULL').bind(licence,id).run();
 order=await e.DB.prepare('SELECT * FROM paypal_orders WHERE id=?').bind(id).first();
 }
 // Persist the first attempt; Resend's idempotency key deduplicates concurrent sends and crash retries.
 // Stop automatic retries before Resend's 24-hour idempotency window expires; investigate manually.
 const attempt=await e.DB.prepare("UPDATE paypal_orders SET email_attempt_at=COALESCE(email_attempt_at,CURRENT_TIMESTAMP) WHERE id=? AND email_sent_at IS NULL AND (email_attempt_at IS NULL OR email_attempt_at>datetime('now','-23 hours'))").bind(id).run();
 if(!attempt.meta.changes)return;
 const recipient=trial?trial.recipient:customerRecipient(e,order);
 const body={from:e.EMAIL_FROM,to:[recipient],subject:(e.MODE==='test'?'TEST | ':'')+'BigFun order '+id,text:'Thank you for your BigFun purchase. Order: '+id+'\nProduct: '+order.product+'\nTotal paid: '+(order.currency??'NZD')+' '+(order.amount_total/100).toFixed(2)+'\n'+(genuineTrial?'SANDBOX TEST ONLY. A genuine temporary trial code is included. No permanent licence has been issued.':preview?'SANDBOX TEST ONLY. No real licence has been issued.':order.product==='kiwi'?'Your full software licence is included below.':'Your order is awaiting dispatch. Contact bob@bigfun.co.nz for assistance.')};
 if(contact){
 body.text='Hi '+contact.name+',\n\n'+body.text+'\n\nCustomer email: '+contact.email+'\nContact number: '+contact.phone;
 if(order.mode==='test')body.text+='\nTEST PAYMENT ONLY - no real money charged. This email is routed to the configured test inbox.';
 if(order.product==='pulse')body.text+='\n\nDelivery address:\n'+deliveryText(contact.delivery)+'\nShipping: NZD '+(order.shipping_amount/100).toFixed(2)+'\nDelivery instructions: '+(contact.delivery.instructions||'None')+(order.mode==='test'?'\nTEST ORDER - no goods will be dispatched.':'\nBigFun will arrange dispatch manually.');
 body.reply_to=['bob@bigfun.co.nz'];
 }
 if(trial){
 body.text+='\n\nYour Kiwi-Booth trial activation code:\n'+trial.code+'\n\nRedeem before: '+new Date(trial.expires).toISOString()+' (UTC). Enter the code in Kiwi-Booth trial activation. The trial service lasts four hours after redemption. This is not a permanent licence. Download the installer from '+new URL('/download-trial.html',e.SITE_URL).href+'. No paid configuration file is included in this test.';
 }else if(preview){
 body.text+='\n\nSample activation key: SANDBOX-ONLY-NOT-A-LICENCE\nThe attached file is a delivery test only. Neither the sample key nor the file activates Kiwi-Booth.';
 body.attachments=[{filename:'kiwi-booth-SANDBOX-ONLY.json',content:btoa(JSON.stringify({testOnly:true,activatesSoftware:false,orderId:order.id}))}];
 }else if(order.product==='kiwi'){
 const bundle=readLicenceBundle(JSON.parse(order.licence_json));
 body.text+='\n\nYour activation key: '+bundle.activationKey+'\nOpen Kiwi-Booth and enter the key in its activation screen. Import the attached configuration file as directed by the application. No website activation is needed.';
 body.attachments=[{filename:bundle.filename,content:bundle.contentBase64}];
 }
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'bigfun-'+id},body:JSON.stringify(body)});
 if(!response.ok)throw Error('Email delivery request failed: '+response.status);
 const sent=await response.json();
 await e.DB.prepare("UPDATE paypal_orders SET email_id=?,email_sent_at=CURRENT_TIMESTAMP,fulfilment=CASE WHEN product='kiwi' THEN 'digital' ELSE fulfilment END WHERE id=? AND email_sent_at IS NULL").bind(sent.id,id).run();
}

async function sendOrder(e,id){
 await ensureContacts(e.DB);
 const order=await e.DB.prepare('SELECT * FROM paypal_orders WHERE id=?').bind(id).first();
 if(!order||order.mode!==e.MODE||order.status!=='paid')return;
 const record=await getContact(e.DB,id);
 // Independent fulfilment paths: a trial issuer failure must not prevent the paid-order alert.
 // Do not report a verified payment as failed because email is temporarily unavailable.
 if(record){try{await sendCompanyOrder(e,order,record);}catch(error){console.error('Company notification pending:',error.message);}}
 try{await sendCustomerOrder(e,id,record?.details);}catch(error){console.error('Customer fulfilment pending:',error.message);}
}
async function reconcile(e,sid,captureApproved){
 if(typeof sid!=='string'||!/^[A-Z0-9]{5,40}$/.test(sid))return 'unknown';
 const row=await e.DB.prepare('SELECT * FROM paypal_orders WHERE session_id=?').bind(sid).first();
 if(!row||row.mode!==e.MODE)return 'unknown';
 if(row.status==='paid'){await sendOrder(e,row.id);return 'paid';}
 let order=await paypal(e,'/v2/checkout/orders/'+sid);
 if(!validateOrder(order,row,e.PAYPAL_MERCHANT_ID))throw Error('Order verification mismatch');
 if(order.status==='APPROVED'&&captureApproved){
   if(row.product==='kiwi'&&(!enabled(e,'kiwi')||sandboxOrder(row)&&!sandboxKiwi(e)||trialOrder(row)&&!trialReady(e)||!sandboxOrder(row)&&!(e.KIWI_ENABLED==='true'&&e.KIWI_CLIENT_VERIFIED==='true'&&e.KIWI_LICENCE_ISSUER)))return 'pending';
   const unit=order.purchase_units[0];
   if(row.product==='pulse'&&unit.shipping?.address?.country_code!=='NZ')return 'unsupported_shipping';
   const email=row.email||order.payer?.email_address||order.payment_source?.paypal?.email_address;
   if(!email)return 'missing_email';
   try{await paypal(e,'/v2/checkout/orders/'+sid+'/capture',{},row.id+'-capture');}catch(error){if(error.status!==422&&error.status!==409)throw error;}
   order=await paypal(e,'/v2/checkout/orders/'+sid);
   if(!validateOrder(order,row,e.PAYPAL_MERCHANT_ID))throw Error('Captured order mismatch');
 }
 const capture=completedCapture(order,row);
 if(!capture){
   const captures=order.purchase_units[0].payments?.captures||[];
   if(captures.some(c=>['DECLINED','FAILED','DENIED'].includes(c.status))||order.status==='VOIDED'){
     await e.DB.prepare("UPDATE paypal_orders SET status='failed' WHERE id=? AND status='pending'").bind(row.id).run();return 'failed';
   }
   return 'pending';
 }
 const unit=order.purchase_units[0],email=row.email||order.payer?.email_address||order.payment_source?.paypal?.email_address;
 const shipping=unit.shipping||null;
 if(!email||row.product==='pulse'&&shipping?.address?.country_code!=='NZ')throw Error('Missing verified customer details');
 await e.DB.prepare("UPDATE paypal_orders SET status='paid',paid_at=CURRENT_TIMESTAMP,email=?,amount_total=?,shipping_json=?,capture_id=? WHERE id=? AND status!='paid'").bind(email,row.expected_amount+row.shipping_amount,shipping?JSON.stringify(shipping):null,capture.id,row.id).run();
 await sendOrder(e,row.id);return 'paid';
}
async function webhook(req,e){
 const raw=await req.text();if(raw.length>1024*1024)return err('Too large',413);
 let event;try{event=JSON.parse(raw);}catch{return err('Invalid JSON');}
 const headers=req.headers;
 const proof={auth_algo:headers.get('PAYPAL-AUTH-ALGO'),cert_url:headers.get('PAYPAL-CERT-URL'),transmission_id:headers.get('PAYPAL-TRANSMISSION-ID'),transmission_sig:headers.get('PAYPAL-TRANSMISSION-SIG'),transmission_time:headers.get('PAYPAL-TRANSMISSION-TIME'),webhook_id:e.PAYPAL_WEBHOOK_ID,webhook_event:event};
 if(Object.values(proof).some(v=>!v))return err('Missing verification fields',400);
 const result=await paypal(e,'/v1/notifications/verify-webhook-signature',proof);
 if(result.verification_status!=='SUCCESS')return err('Invalid signature',400);
 const type=event.event_type;
 if(type==='CHECKOUT.ORDER.APPROVED')await reconcile(e,event.resource?.id,true);
 else if(['PAYMENT.CAPTURE.COMPLETED','PAYMENT.CAPTURE.PENDING','PAYMENT.CAPTURE.DENIED','PAYMENT.CAPTURE.DECLINED'].includes(type))await reconcile(e,event.resource?.supplementary_data?.related_ids?.order_id,false);
 return json({received:true});
}
export default {
 async fetch(req,e){
 const url=new URL(req.url);
 try{
 if(['/download-trial.html','/download-trial','/api/download/trial'].includes(url.pathname))return await downloadTrial(req);
 if(url.pathname==='/api/catalogue'&&req.method==='GET')return catalogue(e);
 if(url.pathname==='/api/checkout'&&req.method==='POST')return await checkout(req,e);
 if(url.pathname==='/api/capture'&&req.method==='POST'){const data=await body(req,e);return json({status:await reconcile(e,data?.token,true)});}
 if(url.pathname==='/api/webhook'&&req.method==='POST')return await webhook(req,e);
 if(url.pathname.startsWith('/api/'))return err('Not found',404);
 return e.ASSETS.fetch(req);
 }catch(error){console.error('Shop operation failed:',error.message);return err('Shop operation temporarily unavailable',503);}
 },
 async scheduled(_event,e,ctx){
 ctx.waitUntil((async()=>{await ensureContacts(e.DB);const rows=await e.DB.prepare("SELECT o.id FROM paypal_orders o LEFT JOIN shop_order_contacts c ON c.order_id=o.id WHERE o.mode=? AND o.status='paid' AND ((o.email_sent_at IS NULL AND (o.email_attempt_at IS NULL OR o.email_attempt_at>datetime('now','-23 hours'))) OR (c.order_id IS NOT NULL AND c.company_email_sent_at IS NULL AND (c.company_email_attempt_at IS NULL OR c.company_email_attempt_at>datetime('now','-23 hours')))) ORDER BY o.paid_at LIMIT 25").bind(e.MODE).all();for(const row of rows.results){try{await sendOrder(e,row.id);}catch{console.error('Order email retry failed',row.id);}}})());
 }
};

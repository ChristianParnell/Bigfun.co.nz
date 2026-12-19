import {companyMessage} from './order-contact.mjs';
const ddl="CREATE TABLE IF NOT EXISTS shop_order_contacts (\n order_id TEXT PRIMARY KEY REFERENCES paypal_orders(id),\n details_json TEXT NOT NULL,\n company_email_attempt_at TEXT,\n company_email_sent_at TEXT,\n company_email_id TEXT\n)";
export async function ensureContacts(db){await db.prepare(ddl).run();}
export async function getContact(db,id){
 const row=await db.prepare('SELECT * FROM shop_order_contacts WHERE order_id=?').bind(id).first();
 return row?{...row,details:JSON.parse(row.details_json)}:null;
}
export async function sendCompanyOrder(e,order,contact,fetcher=fetch){
 if(!contact||contact.company_email_sent_at||order.status!=='paid'||order.mode!==e.MODE)return;
 const id=order.id;
 const attempt=await e.DB.prepare("UPDATE shop_order_contacts SET company_email_attempt_at=COALESCE(company_email_attempt_at,CURRENT_TIMESTAMP) WHERE order_id=? AND company_email_sent_at IS NULL AND (company_email_attempt_at IS NULL OR company_email_attempt_at>datetime('now','-23 hours'))").bind(id).run();
 if(!attempt.meta.changes)return;
 const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'bigfun-company-'+id},body:JSON.stringify(companyMessage(e,order,contact.details))});
 if(!response.ok)throw Error('Company email request failed: '+response.status);
 const sent=await response.json();
 if(typeof sent.id!=='string'||!sent.id)throw Error('Company email response missing id');
 await e.DB.prepare('UPDATE shop_order_contacts SET company_email_id=?,company_email_sent_at=CURRENT_TIMESTAMP WHERE order_id=? AND company_email_sent_at IS NULL').bind(sent.id,id).run();
}

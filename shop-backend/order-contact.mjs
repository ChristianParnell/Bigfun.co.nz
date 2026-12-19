// Collect only details needed to fulfil a one-time order. No payment/card data.
export const companyEmail='bob@bigfun.co.nz';

const clean=(v,max,required=true)=>{
 if(typeof v!=='string')return required?null:'';
 const t=v.trim();
 return (!t&&required)||t.length>max||/[\u0000-\u001f\u007f]/.test(t)?null:t;
};

export function emailAddress(v){
 const t=clean(v,254);
 if(!t||!/^[^\s@<>,;:"\\]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(t))return null;
 const at=t.lastIndexOf('@'),local=t.slice(0,at);
 if(local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..'))return null;
 return local+'@'+t.slice(at+1).toLowerCase();
}

export function validateContact(data,product){
 const fail=error=>({error});
 if(!data||typeof data!=='object')return fail('Enter your contact details before paying.');
 const name=clean(data.name,100),email=emailAddress(data.email),confirm=emailAddress(data.confirmEmail),phone=clean(data.phone,35);
 if(!name)return fail('Enter your full name.');
 if(!email||!confirm||email!==confirm)return fail('Enter a valid email address and confirm it exactly.');
 if(!phone||!/^\+?[\d ()-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)return fail('Enter a valid contact phone number.');
 const contact={name,email,phone};

 if(product==='pulse'){
  const a=data.delivery||{};
  const address1=clean(a.address1,100),address2=clean(a.address2,60,false),suburb=clean(a.suburb,60,false),city=clean(a.city,80),region=clean(a.region,80,false),postcode=clean(a.postcode,4),instructions=clean(a.instructions,300,false);
  if(!address1||address2===null||suburb===null||!city||region===null||!postcode||!/^\d{4}$/.test(postcode)||a.country!=='NZ'||instructions===null)return fail('Enter a complete New Zealand delivery address and four-digit postcode.');
  contact.delivery={address1,address2,suburb,city,region,postcode,country:'NZ',instructions};
 }
 return {contact};
}

export function paypalShipping(contact){
 const a=contact.delivery;
 const line2=[a.address2,a.suburb].filter(Boolean).join(', ');
 return {
  name:{full_name:contact.name},
  address:{
   address_line_1:a.address1,
   ...(line2?{address_line_2:line2}:{}),
   admin_area_2:a.city,
   ...(a.region?{admin_area_1:a.region}:{}),
   postal_code:a.postcode,
   country_code:'NZ'
  }
 };
}

export function deliveryText(a){
 return [a.address1,a.address2,a.suburb,[a.city,a.region,a.postcode].filter(Boolean).join(' '),'New Zealand'].filter(Boolean).join('\n');
}

export function customerRecipient(e,order){
 return e.MODE==='test'?e.TEST_EMAIL:order.email;
}

export function companyMessage(e,order,contact){
 if(order.status!=='paid'||!order.capture_id||order.mode!==e.MODE)throw Error('Unverified company notification');

 const test=order.mode==='test';
 const physical=order.product==='pulse';
 const title=physical?'BFIO board - delivery order':'Kiwi-Booth software - paid order';
 const currency=order.currency??'NZD';

 const lines=[
  test?'SANDBOX TEST ONLY - DO NOT DISPATCH. No real money received.':'PAYMENT CONFIRMED',
  physical?(test?'Test delivery information follows.':'Action required: manually dispatch this order.'):'Digital software order. Customer email fulfilment is tracked separately.',
  'Order number: '+order.id,
  'PayPal capture: '+order.capture_id,
  'Paid at (UTC): '+order.paid_at,
  'Product: '+(physical?'BFIO I/O board':'Kiwi-Booth software'),
  'Quantity: 1',
  'Item: '+currency+' '+(order.expected_amount/100).toFixed(2),
  'Shipping: '+currency+' '+(order.shipping_amount/100).toFixed(2),
  'Total: '+currency+' '+(order.amount_total/100).toFixed(2),
  '',
  'CUSTOMER DETAILS',
  'Name: '+contact.name,
  'Email: '+contact.email,
  'Phone: '+contact.phone
 ];

 if(physical){
  lines.push('','DELIVERY ADDRESS ENTERED AT CHECKOUT',deliveryText(contact.delivery),'Delivery instructions: '+(contact.delivery.instructions||'None'));

  let pp;
  try{
   pp=JSON.parse(order.shipping_json||'null');
  }catch{}

  const a=pp?.address;

  if(a){
   lines.push('','PAYPAL CONFIRMED ADDRESS (compare before dispatch)',[pp.name?.full_name,a.address_line_1,a.address_line_2,[a.admin_area_2,a.admin_area_1,a.postal_code].filter(Boolean).join(' '),a.country_code].filter(Boolean).join('\n'));
  }else{
   lines.push('','PayPal delivery address missing: review before dispatch.');
  }
 }

 return {
  from:e.EMAIL_FROM,
  to:[companyEmail],
  subject:(test?'TEST | DO NOT DISPATCH | ':'')+title+' | '+order.id,
  text:lines.join('\n')
 };
}

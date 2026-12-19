'use strict';
const $ = id => document.getElementById(id);
const menu = document.querySelector('.menu');
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  $('navigation').classList.toggle('open',open);
});
const status = message => { $('shop-status').textContent = message; };
const money = cents => new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD'}).format(cents/100)+' NZD';
let catalogue;
let busy=false;
const result = new URLSearchParams(location.search).get('checkout');
async function capture(){
 const token=new URLSearchParams(location.search).get('token');
 if(!token){status('Missing PayPal order reference. Contact BigFun if you paid.');return;}
 status('Verifying your PayPal payment…');
 try{
 const r=await fetch('/api/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
 const data=await r.json();if(!r.ok)throw Error();
 const messages={paid:'Payment verified. Check your email for confirmation.',pending:'Payment is pending. We will email you once it is confirmed.',failed:'Payment was not completed. Contact BigFun or try again.',unsupported_shipping:'Only New Zealand shipping is supported. Your order has not been captured by this request.',missing_email:'PayPal did not provide your email. Contact BigFun before trying again.',unknown:'Order not found. Contact BigFun if you paid.'};
 status(messages[data.status]||'Payment status unavailable. Contact BigFun if you paid.');
 if(data.status==='paid')history.replaceState(null,'',location.pathname);
 }catch{status('We could not confirm payment yet. Do not pay again until you check your PayPal account or contact BigFun.');}
}
for(const img of document.querySelectorAll('.shop-cover')){
 const show=()=>{if(img.naturalWidth){img.hidden=false;img.parentElement.classList.add('has-cover');}};
 img.addEventListener('load',show);if(img.complete)show();
}
async function load() {
  try {
    const response = await fetch('/api/catalogue',{cache:'no-store'});
    if(!response.ok) throw Error();
    catalogue=await response.json();
    $('mode').hidden=catalogue.mode!=='test';
    $('mode').textContent='TEST SHOP — no real money is charged.';
    $('kiwi-test-note').hidden=!(catalogue.mode==='test'&&catalogue.products.kiwi.sandboxPreview);
    if(catalogue.products.kiwi.trialEmailTest) $('kiwi-test-note').textContent='NZ$1 sandbox test. No real money is charged. A genuine temporary trial code will be sent to the configured test inbox, not a permanent licence.';
    $('kiwi-buy').textContent=catalogue.mode==='test'&&catalogue.products.kiwi.sandboxPreview?'Test purchase with PayPal ↗':'Buy full licence with PayPal ↗';
    for (const key of ['pulse','kiwi']) {
      const product=catalogue.products[key];
      if(Number.isInteger(product.amount)) $(key+'-price').textContent=money(product.amount);
      $(key+'-buy').disabled=!product.available;
    }

    if(result==='approved') await capture();
    else if(result==='cancelled') status('Checkout cancelled. You can return to the shop and try again.');
    else status(Object.values(catalogue.products).some(p=>p.available)?'Choose a product to continue to secure PayPal Checkout.':'Paid purchases are not available yet. Download the free Kiwi-Booth trial below.');
  } catch { status('Paid checkout is not available yet. The free Kiwi-Booth trial is available below. Rental enquiries are unaffected.'); }
}
async function checkout(product) {
  if(busy||!catalogue?.products[product]?.available) return;
  busy=true; $('pulse-buy').disabled=true; $('kiwi-buy').disabled=true;
  status('Opening secure checkout…');
  try {
    const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product})});
    const data=await response.json();
    if(!response.ok) throw Error(data.error||'Checkout unavailable.');
    const url=new URL(data.url);
    if(url.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(url.hostname)) throw Error('Invalid checkout URL.');
    location.assign(url.href);
  } catch(e) { status(e.message||'Unable to open checkout. Please retry.'); }
  finally { busy=false; for(const key of ['pulse','kiwi']) $(key+'-buy').disabled=!catalogue.products[key].available; }
}
$('pulse-buy').addEventListener('click',()=>checkout('pulse'));
$('kiwi-buy').addEventListener('click',()=>checkout('kiwi'));
window.addEventListener('pageshow',e=>{if(e.persisted)load();});
load();

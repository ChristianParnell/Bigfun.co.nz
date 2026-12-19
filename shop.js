'use strict';
const $ = id => document.getElementById(id);
const menu = document.querySelector('.menu');
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  $('navigation').classList.toggle('open',open);
});
const status = message => { $('shop-status').textContent = message; };
const keys = ['pulse','kiwi'];
const expectedCurrency = {pulse:'NZD',kiwi:'USD'};
const money = (cents,currency) => new Intl.NumberFormat('en-US',{
  style:'currency',currency,currencyDisplay:'code'
}).format(cents/100);
let catalogue;
let busy=false;
let selectedProduct=null;
const productNames={pulse:'BFIO I/O board',kiwi:'Kiwi-Booth software'};
const result = new URLSearchParams(location.search).get('checkout');
function validProduct(key,p){
 return !!p && p.currency===expectedCurrency[key] &&
   Number.isSafeInteger(p.amount) && p.amount>0 &&
   Number.isSafeInteger(p.shipping) && p.shipping>=0 &&
   Number.isSafeInteger(p.amount+p.shipping) &&
   (key!=='kiwi'||p.shipping===0);
}
function canBuy(key){
 const p=catalogue?.products?.[key];
 return !busy && ['test','live'].includes(catalogue?.mode) && validProduct(key,p) && p.available===true;
}
function updateButtons(){
 for(const key of keys) $(key+'-buy').disabled=!canBuy(key);
}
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
  catalogue=undefined;
  updateButtons();
  if(selectedProduct) $('checkout-submit').disabled=true;
  try {
    const response = await fetch('/api/catalogue',{cache:'no-store'});
    if(!response.ok) throw Error();
    catalogue=await response.json();
    if(!catalogue?.products || !['test','live'].includes(catalogue.mode))throw Error();
    $('mode').hidden=catalogue.mode!=='test';
    $('mode').textContent='TEST SHOP — no real money is charged.';
    const kiwi=catalogue.products.kiwi;
    const preview=catalogue.mode==='test'&&validProduct('kiwi',kiwi)&&kiwi.sandboxPreview===true;
    $('kiwi-test-note').hidden=!preview;
    if(preview){
      $('kiwi-test-note').textContent=money(kiwi.amount,'USD')+' sandbox test. No real money is charged. '+(kiwi.trialEmailTest?'A temporary trial code will be sent to the configured test inbox, not a permanent licence.':'Test fulfilment does not issue a permanent licence.');
    }
    $('kiwi-buy').textContent=preview?'Test purchase with PayPal ↗':'Buy full licence with PayPal ↗';
    for (const key of keys) {
      const p=catalogue.products[key];
      $(key+'-price').textContent=validProduct(key,p)?money(p.amount,p.currency):'Purchase unavailable';
    }
    updateButtons();
    if(selectedProduct) renderSummary();
    if(result==='approved') await capture();
    else if(result==='cancelled') status('Checkout cancelled. You can return to the shop and try again.');
    else status(keys.some(canBuy)?'Choose an available product to continue to secure PayPal Checkout.':'Paid purchases are not available yet. Download the current free Kiwi-Booth trial below.');
  } catch {
    catalogue=undefined;
    updateButtons();
    if(selectedProduct) renderSummary();
    if(result==='approved') await capture();
    else status('Paid checkout is not available yet. The current free Kiwi-Booth trial is available below. Rental enquiries are unaffected.');
  }
}
function renderSummary(){
 const p=catalogue?.products?.[selectedProduct];
 if(!validProduct(selectedProduct,p)){
   $('summary-price').textContent='Unavailable';
   $('summary-shipping').textContent='Unavailable';
   $('summary-total').textContent='Unavailable';
   $('summary-currency-label').textContent='Total';
   $('checkout-submit').disabled=true;
   return;
 }
 $('summary-product').textContent=productNames[selectedProduct];
 $('summary-price').textContent=money(p.amount,p.currency);
 $('summary-shipping').textContent=p.shipping?money(p.shipping,p.currency):'No shipping charge';
 $('summary-total').textContent=money(p.amount+p.shipping,p.currency);
 $('summary-currency-label').textContent='Total ('+p.currency+')';
 $('checkout-mode-note').textContent=catalogue.mode==='test'?'Sandbox test only. No real money is charged. Customer emails go to the configured test inbox; no goods will be dispatched.':'A one-time payment. No subscription.';
 $('checkout-submit').disabled=!canBuy(selectedProduct);
}
function openCheckout(product){
 if(!canBuy(product))return;
 selectedProduct=product;
 $('checkout-title').textContent=productNames[product]+' checkout';
 $('delivery-fields').hidden=product!=='pulse';
 $('delivery-fields').disabled=product!=='pulse';
 $('checkout-panel').hidden=false;
 $('details-confirm').checked=false;
 $('checkout-error').textContent='';
 renderSummary();
 $('checkout-panel').scrollIntoView({behavior:'smooth',block:'start'});
 $('checkout-title').focus({preventScroll:true});
}
function closeCheckout(){
 if(busy)return;
 const previous=selectedProduct;
 $('checkout-panel').hidden=true;selectedProduct=null;
 $('checkout-error').textContent='';
 if(previous)$(previous+'-buy').focus();
}
function checkEmails(){
 const a=$('contact-email').value.trim(),b=$('contact-confirm').value.trim();
 const normalize=v=>{const i=v.lastIndexOf('@');return v.slice(0,i+1)+v.slice(i+1).toLowerCase();};
 $('contact-confirm').setCustomValidity(a&&b&&normalize(a)!==normalize(b)?'Your email addresses must match.':'');
}
for(const id of ['contact-email','contact-confirm'])$(id).addEventListener('input',checkEmails);
$('checkout-close').addEventListener('click',closeCheckout);
$('checkout-form').addEventListener('submit',e=>{e.preventDefault();checkEmails();if(e.target.reportValidity())checkout(selectedProduct);});
async function checkout(product){
 if(!canBuy(product))return;
 const value=id=>$(id).value.trim();
 const contact={name:value('contact-name'),phone:value('contact-phone'),email:value('contact-email'),confirmEmail:value('contact-confirm')};
 if(product==='pulse')contact.delivery={address1:value('delivery-address1'),address2:value('delivery-address2'),suburb:value('delivery-suburb'),city:value('delivery-city'),region:value('delivery-region'),postcode:value('delivery-postcode'),country:'NZ',instructions:value('delivery-instructions')};
 busy=true;updateButtons();$('checkout-close').disabled=true;$('checkout-submit').disabled=true;
 $('checkout-error').textContent='Opening secure PayPal checkout…';
 try{
   const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product,contact})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Checkout unavailable.');
   const url=new URL(data.url);
   if(url.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(url.hostname))throw Error('Invalid checkout URL.');
   location.assign(url.href);
 }catch(e){$('checkout-error').textContent=e.message||'Unable to open checkout. Please retry.';}
 finally{busy=false;$('checkout-close').disabled=false;updateButtons();renderSummary();}
}
$('pulse-buy').addEventListener('click',()=>openCheckout('pulse'));
$('kiwi-buy').addEventListener('click',()=>openCheckout('kiwi'));
window.addEventListener('pageshow',e=>{if(e.persisted)load();});
load();

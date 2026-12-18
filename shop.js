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
async function load() {
  try {
    const response = await fetch('/api/catalogue',{cache:'no-store'});
    if(!response.ok) throw Error();
    catalogue=await response.json();
    $('mode').hidden=catalogue.mode!=='test';
    $('mode').textContent='TEST SHOP — no real money is charged.';
    for (const key of ['pulse','kiwi']) {
      const product=catalogue.products[key];
      if(Number.isInteger(product.amount)) $(key+'-price').textContent=money(product.amount);
      $(key+'-buy').disabled=!product.available;
    }
    if(catalogue.trialUrl) {
      const url=new URL(catalogue.trialUrl);
      if(url.protocol==='https:') { $('trial').href=url.href; $('trial').hidden=false; $('trial-note').textContent='Free download. No payment required.'; }
    }
    if(result==='complete') status('Checkout returned. We will email you after Stripe verifies payment. This page alone does not confirm payment.');
    else if(result==='cancelled') status('Checkout cancelled. You can return to the shop and try again.');
    else status(Object.values(catalogue.products).some(p=>p.available)?'Choose a product to continue to secure Stripe Checkout.':'Shop preview. Purchases are not available yet.');
  } catch { status('Shop is not configured or temporarily unavailable. Rental enquiries are unaffected.'); }
}
async function checkout(product,device) {
  if(busy||!catalogue?.products[product]?.available) return;
  busy=true; $('pulse-buy').disabled=true; $('kiwi-buy').disabled=true;
  status('Opening secure checkout…');
  try {
    const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product,device})});
    const data=await response.json();
    if(!response.ok) throw Error(data.error||'Checkout unavailable.');
    const url=new URL(data.url);
    if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com') throw Error('Invalid checkout URL.');
    location.assign(url.href);
  } catch(e) { status(e.message||'Unable to open checkout. Please retry.'); }
  finally { busy=false; for(const key of ['pulse','kiwi']) $(key+'-buy').disabled=!catalogue.products[key].available; }
}
$('pulse-buy').addEventListener('click',()=>checkout('pulse',null));
$('kiwi-form').addEventListener('submit',e=>{e.preventDefault();checkout('kiwi',e.target.elements.device.value.trim().toLowerCase());});
window.addEventListener('pageshow',e=>{if(e.persisted)load();});
load();

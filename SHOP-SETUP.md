# BigFun shop — setup and acceptance guide

Status: development branch only. Do not enable live purchases until every acceptance check passes. Existing rental enquiry code is unchanged. Product photography, pricing, terms, shipping fees and Kiwi-Booth files are not supplied. The software activation format is a proposed interface, not confirmed compatibility.

## 1. Stripe business account
Go to https://dashboard.stripe.com/register and register your NZ business using its legal name, NZ address and owner details. Complete business verification, bank payout details, business category, support contact and statement descriptor. Do not send identity documents or keys through chat. Select a test sandbox in the dashboard. Enable customer receipts and review refund, dispute and tax settings before going live.
https://docs.stripe.com/get-started/account

## 2. Products and prices
In test mode use Product catalogue > Add product. Create Pulse I/O Board and Kiwi-Booth software licence separately. Choose one-time, NZD, fixed prices. Decide whether displayed prices include GST with your accountant. The current code assumes the configured price is the final product subtotal (no additional tax or discounts). Do not enable automatic tax or promotion codes without updating amount validation. Copy each price_ ID. Create a fixed NZD shipping rate in Stripe for the Pulse board; copy its shr_ ID. Current checkout supports one unit per order, NZ shipping only, no combined cart or stock tracking. Set prices only after owner approval.
https://docs.stripe.com/products-prices/overview
https://docs.stripe.com/payments/checkout/shipping

## 3. Cloudflare test environment
Create a Cloudflare account at https://dash.cloudflare.com. Install Node.js 22 or newer and Git from their official sites. In a terminal:
```sh
git clone https://github.com/ChristianParnell/Bigfun.co.nz.git
cd Bigfun.co.nz
git switch feature/shop-stripe-kiwibooth
cd shop-backend
npm install
npm test
npx wrangler login
npx wrangler d1 create bigfun-orders-test
```
Copy the database ID returned into wrangler.toml. Set SITE_URL to the exact HTTPS test Worker origin (no path). Leave MODE=test and both ENABLED flags false. Add the two test price IDs and test shipping ID. Set TEST_EMAIL to an inbox you own and EMAIL_FROM to a verified sender, e.g. BigFun <orders@bigfun.co.nz> after verification. Set no secrets in this file.
```sh
npx wrangler d1 execute bigfun-orders-test --remote --file=schema.sql
npm run deploy
```
Use the assigned workers.dev URL to test the whole site, including existing rental forms. The build copies only public assets. Do not point production DNS at this Worker. Set up a Cloudflare rate limiting rule for POST /api/checkout before public launch; monitor abuse and usage. GitHub Pages is not permitted as free e-commerce hosting; migrate website hosting to Workers for launch, not source control.
https://developers.cloudflare.com/workers/static-assets/
https://developers.cloudflare.com/d1/
https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features

## 4. Email and payment secrets
Create a Resend account at https://resend.com, verify a sending domain using its DNS instructions, and create an API key. Preserve existing MX and unrelated DNS records. In the terminal enter these commands one at a time, pasting the value when prompted. Use the test Stripe secret key (sk_test_ or suitable restricted rk_test_ with required Checkout, Prices and Shipping Rates access).
```sh
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put RESEND_API_KEY
```
In Stripe test mode, open Developers/Workbench > Webhooks > Add endpoint. Enter https://YOUR-TEST-WORKER.workers.dev/api/webhook. Choose checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed and checkout.session.expired. Set API version 2025-03-31.basil if available to match this integration; verify the API shape in testing. Reveal the webhook signing secret (whsec_) and enter:
```sh
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```
Never commit credentials. Stripe hosted Checkout collects card details, customer email and physical shipping address. The browser never determines the price or confirms payment. Set PULSE_ENABLED=true only after configuration, then npm run deploy. Test mode emails are redirected to TEST_EMAIL.

## 5. Free trial download
Supply the actual installer, source code, build instructions and sample trial/full configuration (remove secrets). Review dependencies and signing requirements; publish a malware-scanned, versioned installer with a SHA-256 checksum through a GitHub release if its licence permits public distribution, or Cloudflare R2 if appropriate. Set TRIAL_URL to its HTTPS download URL and redeploy. No payment or email is required for trial download. Do not publish unrestricted paid configurations or signing keys. Confirm the installer limits successful prints to ten, not simply a user-editable INI/JSON field. Define what counts as a print, failed prints, reboot, reinstall and factory reset behavior.

## 6. Offline activation design
This is a proposed protocol; keep KIWI_ENABLED=false and KIWI_CLIENT_VERIFIED=false until the real software implements and passes it.
Generate a test key pair locally:
```sh
node generate-keys.mjs
npx wrangler secret put LICENCE_PRIVATE_JWK < licence.private.json
```
Store private key offline in a protected backup, never commit it. The public JWK may be embedded in the client. Use distinct test and production key pairs, and production client must reject test licences. Do not use test signing keys in the released client.
The device generates a stable 64-character lowercase hex SHA-256 device request from a suitable installation/device identity (selection depends on OS and hardware). Avoid transmitting raw hardware serial numbers. Copy it into the shop before purchase. Licence envelope JSON has format=bigfun-licence-v1, payload=base64url(UTF-8 JSON), signature=base64url(raw 64-byte P-256 ECDSA r||s signature). The signature covers UTF-8 bytes of the exact encoded payload string, not a reserialized object. Payload fields: version, product, edition, licenceId, device, issuedAt, mode. Client verifies signature with pinned public key, checks format/version/product/edition/mode/device and only then enables full functionality. Verify every startup and on protected print paths. Store signed file, never an editable unlocked boolean. Keep trial state in OS-protected storage and handle concurrent print requests atomically. Offline protection cannot guarantee resistance to OS admins, binary patching, VM snapshots or reinstall attacks; device recovery and transfer policy needed.
After verified Stripe payment, backend records order and stores a single canonical signed licence via conditional database update. Resend emails attachment; retries reuse stored licence and order id. Client import works offline by USB/file transfer. Test real client compatibility before setting both KIWI flags true. Refunds cannot remotely revoke permanently offline licences; establish policy.

## 7. Hardware fulfilment and records
Open Cloudflare D1 > bigfun-orders-test > Console. Only authorised staff should access records. Run:
```sql
SELECT id, email, amount_total, shipping_json, paid_at
FROM orders WHERE mode='test' AND product='pulse' AND status='paid' AND fulfilment='unfulfilled';
```
In production change mode to live. Compare with Stripe Payments, pack, ship and contact customer with tracking. Mark order shipped using its exact ID:
```sql
UPDATE orders SET fulfilment='shipped',tracking='TRACKING'
WHERE id='ORDER_UUID' AND product='pulse' AND status='paid';
```
D1 stores paid/pending/expired/async-failed records. Normal card declines are handled by Stripe Checkout and can be retried; consult Stripe dashboard for individual failed attempts. Cancellation returns to shop; unpaid session remains pending until expiry. Do not ship based on success redirect. Inventory, shipping labels, refund reconciliation and dispatch notifications are manual in this version. Review pending/paid unsent orders daily and investigate failed email after 23 hours; check Resend before manually sending the stored licence again. Set data retention/access and backup policy; do not export customer details to public GitHub. Configure provider alerts and confirm actual email delivery (API acceptance is not inbox delivery).

## 8. Test without real money
Run npm test for signature tests. Deploy test Worker and use test prices/keys only. Use Stripe test card 4242 4242 4242 4242 with any future expiry and CVC, and a test NZ address. Try 4000 0000 0000 0002 for decline. See https://docs.stripe.com/testing for other cases.
Acceptance checks:
- Desktop/mobile nav and rental forms still work; test both hire and placement using clearly labelled test enquiries.
- Trial link works without login or payment; verify prints 1–10, print 11 blocked, reboot/reinstall behavior and concurrent print requests.
- Hardware amount and NZ shipping/address/email are correct; software does not ask for shipping.
- Cancel and decline never produce a paid order/licence. Success redirect alone never issues one.
- Complete real sandbox checkout; verify signed webhook receives 2xx, D1 paid record and email at TEST_EMAIL.
- Resend same webhook in Stripe Dashboard; confirm exactly one licence record and no duplicate confirmation within provider idempotency window. Verify invalid signature rejected.
- Temporarily simulate mail failure in test, restore configuration and verify retry; check cron logs. Test failure after email acceptance and concurrent webhook deliveries.
- Import signed licence into actual Kiwi-Booth; disconnect internet and restart; confirm unlimited use. Change payload/signature/device or use production client with test licence; reject.
- Verify fulfilment, refunds, support, tax, consumer terms, privacy and trial installer authenticity. Record test results before live deployment.

## 9. Production launch
Create a separate Worker, D1 database, configuration file and live Stripe webhook. Copy wrangler.toml to ignored wrangler.live.toml, change name, database name/ID, MODE=live and SITE_URL=https://bigfun.co.nz. Configure separate live price/shipping IDs and verified sender; remove TEST_EMAIL and keep purchase flags disabled initially. Create schema with --config wrangler.live.toml and use that flag on all deploy/secret commands. Generate a distinct production signing key in a separate secure directory, embed public key in production client. Verify all secrets in Cloudflare, never in repo. Build and deploy using npm run build then npx wrangler deploy --config wrangler.live.toml. Configure Cloudflare custom domain and HTTPS once you have approved migration; preserve mail and verification DNS records, and plan rollback. Do not change DNS until the test branch is approved. Merge reviewed branch into main and deploy approved commit. Enable only products that passed testing. Confirm receipt settings, GST treatment, delivery pricing, returns and licence terms. If a real paid order is used for final smoke test, fees/refunds may apply. Monitor orders, Stripe and email logs. The project does not automatically switch on payments.
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
https://docs.stripe.com/keys

## 10. Costs and limitations
Check current Stripe NZ, Cloudflare and Resend pricing before launch. Small-volume hosting may fit free allowances; card fees, email volume, download traffic, tax and chargebacks can incur costs. No paid service has been provisioned by this commit. This code requires deployment, live configuration and acceptance testing. No claim of production readiness until then.
https://stripe.com/nz/pricing
https://developers.cloudflare.com/workers/platform/pricing/
https://resend.com/pricing

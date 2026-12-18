# BigFun shop — PayPal setup and acceptance guide

Development branch: feature/shop-paypal. Live website unchanged. Software licence: NZ$389 one-time, fixed on the server. BFIO board: NZ$95, fixed on the server. Shipping fee and final specifications are awaiting owner approval. Both purchase flags remain false. Cloudflare hosts the website/backend; GitHub remains the source repository.

## 1. PayPal business account
Register or upgrade your business account at https://www.paypal.com/nz/business. Complete legal business/identity verification and link the business bank account. Confirm your account can receive NZD and your GST treatment with your accountant. Do not share passwords or credentials in chat. Review fees, refunds, disputes and payout settings. No PayPal product catalogue is needed: server-side Orders v2 creates a separate one-time purchase with its price.

## 2. Sandbox application
Sign into https://developer.paypal.com/dashboard/ and select Sandbox. Under Apps & Credentials, create an app associated with your sandbox business account. Under Sandbox Accounts, identify or create a separate personal buyer. Copy the sandbox Client ID and merchant ID of the business account. The Client Secret is sensitive; never commit it. PayPal order amounts are expressed in NZD. Kiwi-Booth is hard-coded to 38900 cents. BFIO board is hard-coded to 9500 cents. Set NZ_SHIPPING_CENTS only after confirming the NZ flat-rate shipping fee. Hardware orders currently accept NZ addresses only; software requires no shipping. No cart or stock management.

## 3. Cloudflare Worker and D1
Create a Cloudflare account at https://dash.cloudflare.com. Install Node.js 22+ and Git. Run:
```sh
git clone https://github.com/ChristianParnell/Bigfun.co.nz.git
cd Bigfun.co.nz
git switch feature/shop-paypal
cd shop-backend
npm install
npm test
npx wrangler login
npx wrangler d1 create bigfun-orders-test
```
Copy database ID into wrangler.toml. Set SITE_URL to the exact HTTPS test Worker origin, MODE=test, PAYPAL_CLIENT_ID, PAYPAL_MERCHANT_ID, TEST_EMAIL (your own test inbox) and EMAIL_FROM (verified sender). Leave both ENABLED flags false. Create the PayPal-specific table without deleting legacy order records:
```sh
npx wrangler d1 execute bigfun-orders-test --remote --file=schema.sql
npm run deploy
```
Create/verify Resend sender domain at https://resend.com and create API key. Preserve existing email DNS records. Set secrets interactively:
```sh
npx wrangler secret put PAYPAL_CLIENT_SECRET
npx wrangler secret put RESEND_API_KEY
```
Use the assigned workers.dev HTTPS URL for testing the entire site. Configure rate limiting for POST /api/checkout and POST /api/capture before launch. GitHub Pages restricts free e-commerce hosting; do not use it as the production shop host.

## 4. PayPal webhooks and checkout
In the sandbox app's Webhooks section, register https://YOUR-TEST-WORKER.workers.dev/api/webhook. Subscribe to CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.PENDING and PAYMENT.CAPTURE.DENIED (or other capture decline event available for your account). Copy the webhook ID to PAYPAL_WEBHOOK_ID in wrangler.toml; redeploy. It is an identifier, not the app secret. Backend verifies the signature by calling PayPal's verification API, retrieves the order with its own credentials, checks merchant ID, order IDs, NZD amount, completed final capture and NZ shipping address before fulfilment. Approval alone is never payment. The browser's return triggers capture; verified approval webhook provides a backup if the browser closes. Capture uses a stable idempotency ID and re-reads the PayPal order. A unique capture ID prevents matching multiple local orders. Test missing email, unsupported shipping, pending and declined payments. No customer details should be logged or committed. Only enable PULSE_ENABLED when its shipping and specifications are confirmed. Do not enable the software flags until actual client activation passes testing.
https://developer.paypal.com/api/rest/integration/orders-api
https://developer.paypal.com/api/orders/v2/
https://developer.paypal.com/api/rest/webhooks/
https://developer.paypal.com/docs/api/webhooks/v1/

## Product images
Upload the supplied screenshot as assets/kiwi-booth-cover.webp and the genuine board photo as assets/pulse-io-board.webp on this branch. Cards display the images when available and keep the typographic placeholder otherwise. Do not publish invented board electrical specifications. The screenshot's per-play price is distinct from the NZ$389 licence price.

## 5. Publish the free trial download
The supplied ZIP contains Kiwi-Booth-Setup/Kiwi-Booth-Setup-V1.4.6.exe. ZIP CRC passed; installer behavior and malware scanning have not been independently verified. Confirm the installer is safe and enforces the trial before public distribution.
File: Kiwi-Booth-Setup.zip, 227149211 bytes (217 MiB rounded).
SHA-256: 88afdce46de632ad77d967816a84176b2fee8ccfbcdcac24e1d9bdad80535f44
1. Open https://github.com/ChristianParnell/Bigfun.co.nz/releases/new.
2. Create tag kiwi-booth-v1.4.6-trial, target the approved main branch, title Kiwi-Booth v1.4.6 Free Trial.
3. Attach the original Kiwi-Booth-Setup.zip as a release asset (not a repository file). Do not change the filename or contents. The GitHub Releases limit is 2 GiB per asset. Publish after testing the executable and confirming distribution rights.
4. The shop independently checks the public release API for this tag and exact asset name, uploaded state, size and digest if supplied. The free download button appears when the asset is available. Checkout, PayPal and backend configuration are not needed.
5. Verify the download from a private browser window without GitHub sign-in; compare its checksum, extract and install. Test the 10-print limit and ensure no paid configuration is bundled. The free trial and NZ$389 licence are separate.
For a later trial version, update the tag, expected file metadata, checksum and website copy.

## 6. Offline activation design
This is a proposed protocol; keep KIWI_ENABLED=false and KIWI_CLIENT_VERIFIED=false until the real software implements and passes it.
Generate a test key pair locally:
```sh
node generate-keys.mjs
npx wrangler secret put LICENCE_PRIVATE_JWK < licence.private.json
```
Store private key offline in a protected backup, never commit it. The public JWK may be embedded in the client. Use distinct test and production key pairs, and production client must reject test licences. Do not use test signing keys in the released client.
The device generates a stable 64-character lowercase hex SHA-256 device request from a suitable installation/device identity (selection depends on OS and hardware). Avoid transmitting raw hardware serial numbers. Copy it into the shop before purchase. Licence envelope JSON has format=bigfun-licence-v1, payload=base64url(UTF-8 JSON), signature=base64url(raw 64-byte P-256 ECDSA r||s signature). The signature covers UTF-8 bytes of the exact encoded payload string, not a reserialized object. Payload fields: version, product, edition, licenceId, device, issuedAt, mode. Client verifies signature with pinned public key, checks format/version/product/edition/mode/device and only then enables full functionality. Verify every startup and on protected print paths. Store signed file, never an editable unlocked boolean. Keep trial state in OS-protected storage and handle concurrent print requests atomically. Offline protection cannot guarantee resistance to OS admins, binary patching, VM snapshots or reinstall attacks; device recovery and transfer policy needed.
After verified PayPal capture, backend records order and stores a single canonical signed licence via conditional database update. Resend emails attachment; retries reuse stored licence and order id. Client import works offline by USB/file transfer. Test real client compatibility before setting both KIWI flags true. Refunds cannot remotely revoke permanently offline licences; establish policy.


## 7. Hardware fulfilment and orders
In Cloudflare D1 console, run:
```sql
SELECT id,session_id,capture_id,email,amount_total,shipping_json,paid_at
FROM paypal_orders WHERE mode='test' AND product='pulse' AND status='paid' AND fulfilment='unfulfilled';
```
Cross-check with PayPal transaction activity, pack and dispatch. Mark shipped:
```sql
UPDATE paypal_orders SET fulfilment='shipped',tracking='TRACKING'
WHERE id='ORDER_UUID' AND product='pulse' AND status='paid';
```
Production queries must use mode='live'. Paid records are retained. Check pending orders in PayPal, and do not ship or activate based on browser redirects. Cancellation leaves an uncaptured pending order. Reconcile refunds and disputes manually; an offline perpetual licence cannot be remotely revoked. Review email failures and pending captures daily; verify actual inbox delivery. Automated email retries stop at 23 hours; check Resend before manually resending the stored canonical licence. Set retention and access policies.

## 8. Sandbox acceptance tests
Run npm test. Use PayPal sandbox personal buyer credentials, never a real account. Test purchase of a test hardware item and NZ shipping, cancel, declined/pending cases, NZ-only shipping, missing payer email, browser closed after approval, retry capture, webhook replay, wrong merchant/amount/currency and signature rejection. Check sandbox transaction history, D1 paid state and Resend test inbox. Verify no licence on approval alone and one canonical licence after repeated completed capture events. Test free installer, ten-print enforcement and offline signed licence import on actual client. Review mobile/desktop and rental enquiry regression. Test mode redirects all order emails to TEST_EMAIL. No actual charges in sandbox.

## 9. Live switch
Create separate Worker, D1 database, PayPal Live REST app and live webhooks. Copy wrangler.toml to ignored wrangler.live.toml, set MODE=live, correct production site URL, database ID, business merchant ID, live client ID and webhook ID. Use --config wrangler.live.toml on all commands. Store live PAYPAL_CLIENT_SECRET, RESEND_API_KEY and production LICENCE_PRIVATE_JWK as Worker secrets; keep signing keys separate for sandbox and production. Verify domain ownership, DNS, HTTPS, tax, consumer and delivery terms, returns and support. Deploy approved commit only after review. Enable only accepted products. Do not change DNS until migration approved. No payment has been enabled by committing code.
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/

## 10. Costs and remaining limitations
Review PayPal NZ merchant fees at https://www.paypal.com/nz/webapps/mpp/merchant-fees, Cloudflare pricing and Resend pricing. This is a sandbox-ready code foundation, not a verified deployed shop. Actual merchant credentials, account setup, shipping decisions, image uploads and software source integration remain outstanding. Keep the software disabled until the real client is verified.

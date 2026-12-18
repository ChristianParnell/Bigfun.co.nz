# BigFun shop — PayPal setup and acceptance guide

Development branch: feature/kiwi-in-app-activation. Software licence: NZ$389 one-time, fixed on the server. BFIO board: NZ$95, fixed on the server. Shipping fee and final specifications are awaiting owner approval. Both purchase flags remain false. Cloudflare hosts the website/backend; GitHub remains the source repository.

## 1. PayPal business account
Register or upgrade your business account at https://www.paypal.com/nz/business. Complete legal business/identity verification and link the business bank account. Confirm your account can receive NZD and your GST treatment with your accountant. Do not share passwords or credentials in chat. Review fees, refunds, disputes and payout settings. No PayPal product catalogue is needed: server-side Orders v2 creates a separate one-time purchase with its price.

## 2. Sandbox application
Sign into https://developer.paypal.com/dashboard/ and select Sandbox. Under Apps & Credentials, create an app associated with your sandbox business account. Under Sandbox Accounts, identify or create a separate personal buyer. Copy the sandbox Client ID and merchant ID of the business account. The Client Secret is sensitive; never commit it. PayPal order amounts are expressed in NZD. Kiwi-Booth is hard-coded to 38900 cents. BFIO board is hard-coded to 9500 cents. Set NZ_SHIPPING_CENTS only after confirming the NZ flat-rate shipping fee. Hardware orders currently accept NZ addresses only; software requires no shipping. No cart or stock management.

## 3. Cloudflare Worker and D1
Create a Cloudflare account at https://dash.cloudflare.com. Install Node.js 22+ and Git. Run:
```sh
git clone https://github.com/ChristianParnell/Bigfun.co.nz.git
cd Bigfun.co.nz
git switch feature/kiwi-in-app-activation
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
4. The shop has a direct HTML link to the published release asset. The button works without JavaScript, PayPal, the GitHub API or backend configuration. Verify the release asset remains public and intact before deployment.
5. Verify the download from a private browser window without GitHub sign-in; compare its checksum, extract and install. Test the 10-print limit and ensure no paid configuration is bundled. The free trial and NZ$389 licence are separate.
For a later trial version, update the release link in shop.html, file metadata, checksum and website copy.

## 6. In-program activation and email delivery
The shop does not collect a device code or accept an activation key. Customers download the trial free, then pay NZ$389 through PayPal. After verified capture, the backend requests the actual compatible activation key and configuration file from a private issuer and emails both to the verified payer email. Test emails go to TEST_EMAIL. The key is entered inside Kiwi-Booth; configuration import is performed there too.
Keep KIWI_ENABLED=false and KIWI_CLIENT_VERIFIED=false. The existing Kiwi-Booth implementation and configuration format have not been verified. The previous device-bound sample signer is not used for this checkout. Do not substitute an invented signed file for the actual format. Obtain the activation verification/generation source and representative configuration structure without exposing a master key. If the current program uses a single embedded shared key, it cannot enforce unique customer licences without a client change; prefer embedded public verification keys, not signing secrets.
Implement a private Cloudflare Worker issuer (no public route; workers_dev=false) compatible with the actual client. Add a service binding named KIWI_LICENCE_ISSUER to the shop Worker pointing to that service, separately for test and live. The internal POST /issue receives orderId, paymentId, mode, and Idempotency-Key=orderId. It must persist and reuse exactly one bundle per order, including concurrent calls. Response JSON: format="kiwi-fulfilment-v1", activationKey, filename, contentBase64 (base64 bytes of the actual compatible configuration file). The envelope is an internal delivery contract, not a new Kiwi-Booth file format. The shop stores the canonical bundle in the existing private licence_json column and sends the activation key in the email body and config as attachment. The adapter currently limits the encoded file to 900000 characters; use private authenticated download delivery for larger files if needed. Never publish paid configuration files or keys in GitHub. Restrict database access, logs and backups; use distinct test and production issuer secrets.
No device code means portable keys may be shareable unless the software itself implements suitable controls. Offline verification, trial enforcement, configuration tamper protection and transfer/refund policy remain client-side concerns. Test actual import, key entry, offline use, wrong keys, tampered configurations, duplicate webhook and email retries before enabling sales.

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
Create separate Worker, D1 database, PayPal Live REST app and live webhooks. Copy wrangler.toml to ignored wrangler.live.toml, set MODE=live, correct production site URL, database ID, business merchant ID, live client ID and webhook ID. Use --config wrangler.live.toml on all commands. Store live PAYPAL_CLIENT_SECRET and RESEND_API_KEY as Worker secrets; bind the private production licence issuer with separately secured credentials. Verify domain ownership, DNS, HTTPS, tax, consumer and delivery terms, returns and support. Deploy approved commit only after review. Enable only accepted products. Do not change DNS until migration approved. No payment has been enabled by committing code.
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/

## 10. Costs and remaining limitations
Review PayPal NZ merchant fees at https://www.paypal.com/nz/webapps/mpp/merchant-fees, Cloudflare pricing and Resend pricing. This is a sandbox-ready code foundation, not a verified deployed shop. Actual merchant credentials, account setup, shipping decisions, image uploads and software source integration remain outstanding. Keep the software disabled until the real client is verified.

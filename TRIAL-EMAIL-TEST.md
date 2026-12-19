# Genuine trial email test

Only for the existing NZ$1 PayPal Sandbox checkout. This grants temporary service access, NOT a permanent paid licence. No customer account or live payment changes. The existing trial Worker is unchanged.

1. Deploy the updated bigfun-co-nz Worker. Check its Bindings page for KIWI_TRIAL_ISSUER pointing to kiwi-booth-trial-f95a737c81.
2. Set the existing trial issuer's TRIAL_ISSUER_SECRET value as a Secret with the same name on bigfun-co-nz. Do not put it in source code, chat, screenshots or plain text variables. If the original value cannot be recovered, coordinate a secure rotation with every existing issuer client before proceeding; do not casually rotate the trial Worker secret.
3. Add dashboard text variable KIWI_TRIAL_EMAIL_TEST=true on bigfun-co-nz. Keep MODE=test, KIWI_SANDBOX_CHECKOUT=true, KIWI_ENABLED=false and KIWI_CLIENT_VERIFIED=false. Verify TEST_EMAIL is your inbox and EMAIL_FROM is the verified Resend sender.
4. Open the Worker test shop and confirm the trial email test notice appears. Make ONE new NZ$1 Sandbox purchase. Existing preview orders stay dummy; previously sent emails are not rewritten.
5. Check your inbox for the actual 64-character trial code. Redeem within 24 hours, then test the four-hour service inside the installed client. No real payment or actual paid configuration file is sent. The identity is a dedicated hash of the test inbox; the existing issuer allows one grant per identity. A second test purchase cannot produce another grant. If delivery fails after issuance, check private D1 licence_json for the stored grant and Resend logs; if the issuer succeeded but the database write failed, contact the issuer administrator for recovery. Never delete trial_grants blindly.
6. Disable KIWI_TRIAL_EMAIL_TEST after testing. The dedicated test identity and temporary grant do not demonstrate permanent paid activation. Keep the production licence gates off.

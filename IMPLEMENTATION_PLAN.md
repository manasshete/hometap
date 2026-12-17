# HomeTap implementation plan

**Build Your Bridge · December 17–20, 2026 · Planning only**

## The product

Someone at a checkout shares the merchant's QR payment request with a family member abroad. The payer reviews the recipient and exact USDC cost, then signs a Stellar transaction. Both people see the same payment status. The requester needs a browser, no wallet or account.

**Demo target** — Two devices, one Brazilian PIX sandbox QR for R$25, one signed Stellar testnet USDC payment, one shared receipt. A second attempt during delayed confirmation must leave the original payment intact. The local payout is simulated. Label this on the payment screen, receipt and video.

**Primary entry** — Stellar Payments with Fystack & Gaian, using Gaian. Check whether the same repo can enter the main Payments & Remittances challenge before submitting twice. Verify registration immediately because the listed window has closed. Confirm the exact cutoff and time zone in Passport.

## First two hours determine feasibility

| Check | Evidence needed | If blocked |
|---|---|---|
| Gaian sandbox access | Signed server request succeeds, test payer and linked wallet have approved market access for Brazil | Try Vietnam if market-specific. If credentials are delayed, build using labelled fixtures and keep the live integration marked incomplete. |
| Remote payer model | Confirm with provider documentation or sponsor that a verified payer can pay a merchant QR shared by someone else | If prohibited, pivot to a payer scanning their own QR. Keep the duplicate protection. Never impersonate the requester. |
| Wallet and token | Wallet can sign the required transaction format, holds correct test USDC and has XLM for fees | Start with a supported classic Stellar wallet. Use desktop for the payer if mobile signing fails. |
| Full payment | Parse the sample, quote, place order, sign, submit, verify and read completed status | Debug this before building polished screens. Retain sanitized order ID and transaction hash as evidence. |

No Gaian credentials were evident in the initial workspace or environment variable names. Keep keys in server secrets. Use test identities and test funds only.

## User journey and screens

1. **Request** — Scan with the rear camera over HTTPS, upload a QR image or choose the labelled sandbox example. Decode locally. Send the QR to the backend for parsing. Reject unsupported payloads. Use the fixed QR amount for the first release.
2. **Share** — Show provider-returned recipient details, amount and currency. Keep any requester-supplied note visibly separate. Create an immutable request with a ten-minute app expiry. Share a private link through the OS share sheet or copy link. Keep the requester status view open.
3. **Review** — The authenticated test payer opens the link. Show the actual payee, local total, USDC debit, disclosed fees, quote expiry and testnet label. Require fresh approval if terms change. A shared link alone never authorizes payment.
4. **Pay** — Reserve the request, place one order, validate the transaction against the order, and ask the payer's wallet to sign. Show wallet rejection separately from transfer failure.
5. **Track** — Both devices show distinct stages for submission, ledger confirmation and provider payout. Preserve progress across refreshes. An unknown result stays pending with a status check action.
6. **Receipt** — Show amount, time, shortened reference, testnet explorer link and simulated payout status. Never treat a ledger hash alone as proof that the merchant received fiat.

## Proposed implementation

Use a single TypeScript web application with Next.js, PostgreSQL and an HTTPS deployment. Keep Gaian authentication and order creation on the server. Use a browser QR decoder, Stellar JS SDK and a compatible wallet. Poll from the browser through the server while a request is active. Use a durable database so two devices and server restarts share the same state.

| Server operation | Responsibility |
|---|---|
| POST /api/requests | Validate QR, persist immutable payment terms, issue separate high-entropy share and status tokens |
| GET /api/requests/:token | Return minimal sanitized request and payment state |
| POST /api/requests/:token/quote | Authenticate payer, check market access and request a fresh provider quote |
| POST /api/requests/:token/order | Lock request, bind payer and quote, reserve one attempt and create provider order |
| POST /api/attempts/:id/verify | Bind submitted transaction hash to the order, verify through Gaian and persist result |
| GET /api/attempts/:id/status | Reconcile provider status with ledger evidence and update the shared receipt |

**Records** — Requests store hashed access tokens, encrypted QR payload, recipient summary, amount in minor units, currency, expiry and state. Attempts store request ID, payer reference, provider quote and order IDs, quoted debit as a decimal string, transaction hash, state and timestamps. Keep a redacted event history. Never log raw links, credentials, KYC data or wallet secrets.

### Payment integrity

- Use a database transaction and unique constraint to allow one active or successful attempt per request. Persist the reservation before contacting Gaian. A second click, tab or device returns the existing status.
- If order creation times out, reconcile before opening another attempt. If reconciliation is unavailable, hold for review. Never assume an API request ID guarantees idempotency.
- Before signing, check the network, source, destination, asset issuer, amount, memo and allowed operations against the verified order. Reject unexpected operations.
- After submission, repeat verification on the original transaction. Never create a replacement transfer on a timeout. Request expiry blocks new orders only. Continue tracking existing orders.
- Require provider confirmation of nonpayment and resolution of any prior debit before allowing a new attempt. Keep completed status final. Protection applies to a single HomeTap request, not unrelated scans of the same merchant QR.

## Three-day build order

| Date | Work | Exit condition |
|---|---|---|
| Dec 17 | Verify eligibility and API access. Complete the first sandbox order. Establish database, secrets and deployment. | One independently verifiable testnet hash and Gaian outcome, or a documented blocker and fixture mode. |
| Dec 18 | Build scan, upload, share, review, wallet signing, status and receipt. Add the payment lock and recovery logic. | Two devices complete one request on the hosted app. Refresh and double-click do not create another debit. |
| Dec 19 | Exercise failure paths, test with three people, fix confusing copy, record demo, finish README and submit early. | Public repo, hosted demo, video and proof links attached to Passport. |
| Dec 20 | Submission buffer only. Verify links and team eligibility before the actual cutoff. | Every member has a GitHub-linked builder profile and submission is visible. |

### Ecosystem bonus decision

Timebox to four hours after the payment flow works. Use Passkey Kit for a meaningful signed family authorization if supported, and Reflector for an independent reference comparison only if a relevant feed exists and is fresh. Keep Gaian as the executable quote. Verify wallet interoperability and currency coverage separately. Skip the bonus if either tool would be decorative or jeopardize the demo. Do not count Gaian itself as one of the two bonus tools.

Defer recurring allowances, custody, merchant whitelists, automated spending, fiat bank transfers and production KYC. No custom contract is required for the core QR flow.

## Acceptance tests

- Valid PIX image works. Unsupported QR, altered amount and expired quote cannot proceed.
- A user without a wallet creates and shares a request. A payer can decline without sending funds.
- Two simultaneous approvals result in at most one order and one debit. Refresh resumes the same attempt.
- Gaian sandbox pending and paidbutfailed cases block retries until reconciled. A stuck order remains unresolved. Failure never implies an automatic refund.
- Both screens show the same final status. Receipt links to the correct Stellar testnet transaction.
- A fresh reviewer can run the project using the README and example environment file. No secrets or personal details appear in the public repository or video.

## 90-second demo

**0–15s** — A family member is at a Brazilian checkout and needs R$25. Show the two devices side by side.

**15–35s** — Scan the PIX sample and share the link. Open it on the payer's device.

**35–60s** — Review the merchant and actual quote. Sign once. Use the sandbox pending outcome to show a delay.

**60–75s** — Reopen the link during processing. Show that the second attempt returns the existing order. Both devices update.

**75–90s** — Open the testnet transaction and simulated payout receipt. End with one observation from real user testing.

## Integration references

- [Gaian v2 sandbox, test QR codes and payout outcomes](https://developer.gaian.network/v2/introduction)
- [Gaian onboarding](https://developer.gaian.network/self-serve/overview)
- [Stellar developer documentation](https://developers.stellar.org/docs)
- [Passkey Kit](https://github.com/stellar/passkey-kit) and [Reflector](https://reflector.network/docs)
- [Organizer listing](https://www.risein.com/programs/build-your-bridge-hackathon) and [Stellar Passport](https://demo.stellarpassport.xyz)

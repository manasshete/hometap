# HomeTap

**Pay a specific bill for someone in Brazil, even when the biller doesn't accept crypto.**

HomeTap turns a fixed-amount Brazilian PIX QR into a shareable payment request. A family member can open the link, review the recipient and price, and approve a Stellar USDC payment in Freighter. The payout provider handles the PIX leg in Brazilian reais (BRL). Both people can track the same payment without relying on screenshots or guessing whether the bill was paid.

## The problem

Sending money to someone is not the same as paying their bill. If you're helping family from abroad, you want to know that the money went to the right recipient, in the right amount, and that the biller received it. The biller shouldn't need to set up a wallet or accept USDC.

## Use cases

| Use case | What HomeTap does |
| --- | --- |
| **Family electricity bill** | A relative shares the bill's PIX QR. You review the quote, pay it, and both track the payout. This is the main demo. |
| Pharmacy purchase | A family member shares a fixed-amount PIX QR for a purchase at a participating payment destination. You pay that request instead of sending money separately. |
| Student rent or other household costs | A student shares a supported fixed-amount PIX QR with the person covering the expense. Both can track the same receipt. |

A QR must be supported by the payout provider. Government bills are not assumed to work just because they have a QR. UPI is outside the current scope and would require a separate Indian payment integration.

## How the payment works

1. **Create a request.** The requester uploads a fixed-amount Brazilian PIX QR and shares the payer link. A separate tracking link lets the requester follow the payment.
2. **Review the quote.** HomeTap asks Gaian to quote the payout. The payer sees the recipient, the amount due in BRL, and the USDC cost before approving anything.
3. **Sign in Freighter.** The payer signs a Stellar USDC transaction intended for the provider's settlement flow. **Freighter does not send funds directly to a PIX QR.**
4. **Confirm separately.** HomeTap tracks Stellar transaction confirmation and the PIX payout as two different milestones. An on-chain confirmation alone does not prove the biller received BRL.
5. **Track and recover.** Both links show the same outcome. If the payer refreshes or clicks again mid-payment, HomeTap shows the existing attempt instead of creating another charge.

The intended flow is: **Payer's Freighter wallet → Stellar USDC settlement → Gaian / payout partner → PIX payout in BRL → biller.**

## What already existed, and what HomeTap adds

- **Already exists:** Stellar is the settlement network, Freighter signs the transaction, and Gaian provides the quote and payout infrastructure. PIX is the Brazilian payment rail.
- **HomeTap adds:** A shareable request for a specific bill, a payer approval experience, a shared receipt, and tracking that keeps on-chain settlement separate from payout completion. It also records payment attempts so interruptions don't prompt a blind second charge.

HomeTap is the app that connects those steps. It is not a new stablecoin, exchange, payment rail, or guarantee that every PIX QR can be paid.

## How much does it cost?

| Cost | How to explain it |
| --- | --- |
| **Stellar network fee** | The minimum for one classic payment operation is **0.00001 XLM** (100 stroops). It is paid in XLM and can rise with network demand. |
| **USDC checkout amount** | The Gaian quote gives the USDC amount for the BRL payout using the quoted exchange rate and applicable provider fees. The exact cost comes from the quote, not from the network fee. |

For the demo, show: **“Recipient gets R$25. You pay the quoted USDC total plus the Stellar network fee.”** R$25 is Gaian's sandbox example, not a verified production quote. Do not present the minimum network fee as the all-in cost.

## What is working today?

- **Local demo:** The request, quote, approval, tracking, and receipt screens can be exercised with simulated payments. No funds move in this mode.
- **Integration code:** The Gaian sandbox path and Stellar transaction validation are implemented. The live pilot is designed for an approved payer and uses PostgreSQL.
- **Not yet verified:** A Freighter-signed Stellar Testnet payment matched to the corresponding Gaian sandbox order and payout status. A real-world PIX payout and mainnet readiness are not claimed.

## Run the demo

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`, choose **Create a request**, and use the sample QR. Open both links, approve the simulated payment, then refresh the payer link while it is pending. Verify that the same attempt and eventual receipt appear on both sides.

```sh
npm run check
npm test
npm run build
```

## Next milestone

With Gaian sandbox access, an approved test payer, a funded Freighter Testnet wallet, and PostgreSQL configured, run one R$25 sandbox checkout using the [Testnet acceptance runbook](https://github.com/manasshete/hometap/blob/feature/hometap-checkout/docs/testnet-acceptance.md). Capture the quote, Stellar transaction hash, matching Gaian order, payout status, and identical receipt on both devices. Repeat with a refresh or duplicate approval to check that HomeTap does not initiate a second payment. The Stellar Testnet transfer uses test tokens; the sandbox payout is simulated.

## References

- [HomeTap checkout branch](https://github.com/manasshete/hometap/tree/feature/hometap-checkout)
- [Gaian sandbox and PIX test data](https://developer.gaian.network/v2/introduction#sandbox-test-data)
- [Gaian quote API](https://developer.gaian.network/v2/api-reference/payments/quote)
- [Stellar network fees](https://stellar.org/blog/developers/transaction-submission-timeouts-and-dynamic-fees-faq)

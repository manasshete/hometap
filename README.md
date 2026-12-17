# HomeTap

HomeTap lets someone share a fixed-amount Brazilian PIX request with a family member. The payer reviews a Gaian quote and signs a Stellar USDC payment with Freighter. Both people can track the ledger and the PIX payout.

## Run the local demo

Use Node.js 24 or newer.

```sh
npm ci
npm run dev
```

1. Visit http://localhost:3000 and choose **Create a request**.
2. Use the sample QR or download and upload it. Open the separate payer and tracking links.
3. Get a demo quote, then approve. Reopen the payer link during the delay to see the existing attempt. Both links show the same receipt after about 12 seconds.

Demo mode stores requests in local SQLite under `.hometap/`. It simulates the quote, ledger and payout without moving funds. For a two-device demo, use a hostname reachable by both devices.

## Testnet and mainnet

Follow the [Testnet acceptance runbook](docs/testnet-acceptance.md) for the read-only readiness and receipt checks. Record a live pass only after a Freighter-signed Testnet transaction and matching Gaian order are verified.

The live integration is configured for an approved single-payer pilot. Provision a PostgreSQL database and apply [the schema](lib/schema.sql), for example with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/schema.sql`. Use separate databases and secrets per environment. Store the variables from [.env.example](.env.example) on the server. Create a random payer access code and reconciliation code of at least 32 characters, and a 32-byte Base64 QR encryption key. Distribute the payer access code separately from request links.

1. Select `HOMETAP_MODE=sandbox`. Use Gaian sandbox credentials and an approved Brazilian test payer with a linked Freighter address. Fund that address with testnet XLM for fees and Circle testnet USDC.
2. Host the app over HTTPS. The Dockerfile provides a Node production image. Put it behind an HTTPS proxy with request-size and rate limits for the public request API. Configure your host to redact URLs with payer and status tokens from access and analytics logs.
3. Configure your scheduler to POST `/api/reconcile` once a minute with `Authorization: Bearer <HOMETAP_RECONCILE_CODE>`. Browser tracking also reconciles the original order while a page is open.
4. On sandbox, create a request using [Gaian's R$25 PIX sandbox QR](https://developer.gaian.network/v2/introduction#sandbox-test-data). Confirm recipient, total, Freighter signature, Stellar testnet hash, simulated payout and the same receipt on both devices. Exercise a duplicate approval and an interrupted submission. Gaian credentials and a funded test wallet were unavailable during implementation, so this check is pending.
5. Confirm production tenant access for Brazilian PIX and that Gaian permits a verified payer to pay a checkout shared by another person. Configure a production-approved payer, production credentials, a low BRL cap and a funded mainnet wallet. Use `HOMETAP_MODE=mainnet` and set `HOMETAP_MAINNET_ENABLED=true` after the sandbox run. The first real payment requires the payer to explicitly approve in Freighter.

## Payment recovery

A database constraint permits one attempt per request. HomeTap records the reservation before contacting Gaian, and records the exact transaction hash before broadcasting to Stellar. It validates the source, destination, Circle issuer, amount, memo, fees, expiry and operation before asking Freighter to sign. A Stellar confirmation is tracked separately from the provider payout.

If a reservation or transfer needs review, look up the existing Gaian order and Stellar hash in the database and reconcile against the provider and ledger before deciding how to proceed. Do not clear the attempt to retry an unknown debit. If mainnet needs to be paused, disable `HOMETAP_MAINNET_ENABLED`. Reconciliation for previously submitted hashes can continue.

`npm run check` checks route and TypeScript types. `npm test` verifies Stellar transaction validation. `npm run build` creates the production build.

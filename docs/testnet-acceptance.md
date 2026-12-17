# Stellar Testnet acceptance

## Owner setup

1. In the Gaian sandbox tenant, create or identify a test payer, link their public Stellar account, and complete the Brazilian sandbox market approval with test data. Obtain tenant API credentials for signed calls. [Gaian sandbox requirements](https://developer.gaian.network/v2/introduction#how-the-sandbox-behaves)
2. Open Freighter in a desktop browser and select Testnet. Use the linked wallet with testnet XLM and Circle testnet USDC on its trustline. Keep its secret key and recovery phrase in the wallet. [USDC on Stellar](https://www.circle.com/multi-chain-usdc/stellar)
3. Set up an existing PostgreSQL database for the sandbox and apply [the HomeTap schema](../lib/schema.sql). Set the server variables from [.env.example](../.env.example) in an ignored `.env.local` file or the host's secrets manager. Set `HOMETAP_MODE=sandbox` and leave `HOMETAP_MAINNET_ENABLED` disabled. Share the payer access code through a private channel.
4. Run `npm run testnet:check`. The script checks public Testnet connectivity, database tables, the configured wallet and trustline, Gaian market approval, and the published sandbox PIX QR. It places no order and sends no funds. Use `npm run testnet:check -- --network-only` to check public Testnet access by itself.

## Run the checkout

1. On the request page, choose **Use Gaian sandbox QR** to submit Gaian's published Brazilian sandbox payload to its signed API. Keep the requester tracking link separate from the payer link. [Gaian sandbox PIX payload](https://developer.gaian.network/v2/introduction#sandbox-test-data)
2. In the payer view, enter the payer access code and connect the approved Freighter account. Review the beneficiary, R$25 amount, current USDC quote, and network fee. Prepare the order and explicitly approve the signature in Freighter.
3. Reopen the payer link while the transfer is in progress. Confirm that it returns the existing order and that both views advance to the same receipt. Confirm that the PIX payout is marked as simulated by the provider.
4. Run `npm run testnet:check -- --receipt <transaction-hash>` against the sandbox database. It checks that Stellar Testnet has a successful transaction, HomeTap has a completed receipt for that hash, and Gaian reports a completed order for the same hash. Save the command output with the network, ledger, hash and explorer link in the acceptance record.

The public network check and automated XDR tests are supporting checks. Record the checkout as pending until the owner has signed and the receipt check succeeds. Keep request tokens, API credentials, private keys, and payer codes out of the acceptance record.

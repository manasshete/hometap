# HomeTap development guidance

## Payment acceptance

- Implement and validate wallet checkout on Stellar Testnet first. The payer must explicitly sign the actual checkout transaction in Freighter. Never request, export, store, or share wallet secret keys or recovery phrases.
- Do not move real funds, submit Mainnet transactions, obtain new paid services, or bypass wallet signatures during Testnet implementation and acceptance.
- Complete independent work before requesting owner action. If an approved provider account, credentials, funding, or an owner signature is missing, report the blocker and the exact owner action needed.
- Accept a payment end to end only after the actual Freighter-signed transaction succeeds on Stellar Testnet, Gaian verifies the same hash, and both views show the matching receipt. Record the network, transaction hash and explorer link. Gaian's sandbox simulates the PIX payout. Local simulations, mocked payments, fixtures, and automated unit tests cannot establish a live pass.
- Push completed and tested work to the existing origin on a feature branch. Commit only intended files. Use no direct changes to main, force pushes, pull requests, or merges unless separately authorized. Report checks, branch and commit SHA. Label blocked and unfinished work.

See [Testnet acceptance](docs/testnet-acceptance.md) for setup and evidence checks.

import assert from "node:assert/strict";
import { Account, Asset, Keypair, Memo, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { parseSigned, sandboxIssuer, validatePayment } from "../lib/stellar";

const key = Keypair.random();
const payer = key.publicKey();
const destination = Keypair.random().publicKey();
const maxTime = Math.floor(Date.now() / 1000) + 90;
const expected = { payer, destination, debit: "4.62", memo: "test-order", expiresAt: maxTime * 1000 };
function payment({amount = "4.62", memo = expected.memo, issuer = sandboxIssuer, extra = false, networkPassphrase = Networks.TESTNET} = {}) {
  const builder = new TransactionBuilder(new Account(payer, "7"), { fee: "100", networkPassphrase, timebounds: { minTime: 0, maxTime } })
    .addOperation(Operation.payment({ destination, amount, asset: new Asset("USDC", issuer) }))
    .addMemo(Memo.text(memo));
  if (extra) builder.addOperation(Operation.payment({ destination, amount: "1", asset: Asset.native() }));
  return builder.build();
}
const tx = payment();
const unsigned = validatePayment(tx.toXDR(), expected);
tx.sign(key);
assert.deepEqual(parseSigned(tx.toXDR(), unsigned, payer).hash(), unsigned.hash());
for (const options of [{ amount: "4.63" }, { memo: "other" }, { issuer: Keypair.random().publicKey() }, { extra: true }]) {
  assert.throws(() => validatePayment(payment(options).toXDR(), expected));
}
const wrongNetwork = payment({networkPassphrase: Networks.PUBLIC});
wrongNetwork.sign(key);
assert.throws(() => parseSigned(wrongNetwork.toXDR(), unsigned, payer));
const invalid = payment();
invalid.sign(Keypair.random());
assert.throws(() => parseSigned(invalid.toXDR(), unsigned, payer));
assert.throws(() => parseSigned("not-XDR", unsigned, payer));
console.log("Validated one expected payment; rejected changed memo, amount, issuer, extra operation, network, bad signature, and invalid XDR.");

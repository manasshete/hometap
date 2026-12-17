import { Horizon, Keypair, Networks, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { DemoError } from "./demo";
import { paymentMode } from "./mode";

export const sandboxIssuer = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const mainnetIssuer = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";

export function stellar() {
  const mainnet = paymentMode() === "mainnet";
  return {
    network: mainnet ? Networks.PUBLIC : Networks.TESTNET,
    issuer: mainnet ? mainnetIssuer : sandboxIssuer,
    horizon: new Horizon.Server(mainnet ? "https://horizon.stellar.org" : "https://horizon-testnet.stellar.org"),
  };
}

export function stroops(amount: string) {
  if (typeof amount !== "string" || !/^\d{1,12}(\.\d{1,7})?$/.test(amount)) {
    throw new DemoError("Unsupported settlement amount.", 502);
  }
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
}

type ExpectedPayment = {
  payer: string;
  destination: string;
  memo: string;
  debit: string;
  expiresAt: number;
};

export function validatePayment(xdr: string, expected: ExpectedPayment) {
  const { network, issuer } = stellar();
  const tx = TransactionBuilder.fromXDR(xdr, network);
  if (!(tx instanceof Transaction)) throw new DemoError("Unexpected Stellar envelope.", 422);
  const [op] = tx.operations;
  const maxTime = Number(tx.timeBounds?.maxTime) * 1000;
  const fee = Number(tx.fee);
  const value = tx.memo.value;
  const memo = value instanceof Uint8Array ? Buffer.from(value).toString("utf8") : value;
  if (
    tx.source !== expected.payer || tx.operations.length !== 1 || op?.type !== "payment"
    || (op.source && op.source !== expected.payer) || op.destination !== expected.destination
    || op.asset.getCode() !== "USDC" || op.asset.getIssuer() !== issuer
    || stroops(op.amount) !== stroops(expected.debit) || tx.memo.type !== "text"
    || memo !== expected.memo || !maxTime
    || maxTime > expected.expiresAt + 999 || !Number.isSafeInteger(fee) || fee < 100 || fee > 100_000
  ) throw new DemoError("The Stellar transaction did not match the approved order.", 422);
  return tx;
}

export function validateSignature(signedXdr: string, unsigned: Transaction, payer: string) {
  const signed = TransactionBuilder.fromXDR(signedXdr, stellar().network);
  const key = Keypair.fromPublicKey(payer);
  if (!(signed instanceof Transaction) || !Buffer.from(signed.hash()).equals(unsigned.hash())
    || !signed.signatures.some(signature => key.verify(signed.hash(), signature.signature.toBytes()))) {
    throw new DemoError("Freighter did not sign the approved transaction.", 422);
  }
  return signed;
}

export function parseSigned(xdr: string, unsigned: Transaction, payer: string) {
  try {
    return validateSignature(xdr, unsigned, payer);
  } catch (error) {
    if (error instanceof DemoError) throw error;
    throw new DemoError("Freighter returned an invalid signed transaction.", 422);
  }
}

export async function lookupLedger(hash: string) {
  const host = paymentMode() === "mainnet" ? "https://horizon.stellar.org" : "https://horizon-testnet.stellar.org";
  const response = await fetch(host + "/transactions/" + hash, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return "missing";
  if (!response.ok) throw new DemoError("Stellar ledger status is temporarily unavailable.", 502);
  const record = await response.json() as { hash?: string; successful?: boolean };
  if (record.hash !== hash) throw new DemoError("Stellar returned an unexpected transaction.", 502);
  return record.successful === true ? "successful" : "failed";
}

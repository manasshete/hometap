import { Networks, StrKey } from "@stellar/stellar-sdk";
import { Pool } from "pg";
import { gaian } from "../lib/gaian";
import { gaianSandboxQr } from "../lib/sandbox-qr";
import { sandboxIssuer, stroops } from "../lib/stellar";

const horizon = "https://horizon-testnet.stellar.org";
const explorer = "https://stellar.expert/explorer/testnet/tx/";


async function fromHorizon<T>(path: string) {
  const response = await fetch(horizon + path, { redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error("Horizon request failed");
  return await response.json() as T;
}

async function network() {
  const root = await fromHorizon<{ network_passphrase?: string; history_latest_ledger?: number }>("/");
  if (root.network_passphrase !== Networks.TESTNET || !Number.isSafeInteger(root.history_latest_ledger)) {
    throw new Error("Unexpected Horizon network information");
  }
  console.log("Stellar Testnet is reachable. Latest ledger:", root.history_latest_ledger);
}

function validConfig(checkout: boolean) {
  const required = ["DATABASE_URL", "GAIAN_KEY", "GAIAN_SECRET"];
  if (checkout) required.push("GAIAN_PAYER_USER_ID", "GAIAN_PAYER_WALLET", "HOMETAP_PAYER_CODE", "HOMETAP_QR_KEY", "HOMETAP_MAX_BRL_MINOR");
  const missing = required.filter(name => !process.env[name]?.trim());
  if (process.env.HOMETAP_MODE !== "sandbox" || process.env.HOMETAP_MAINNET_ENABLED === "true") {
    console.error("Set HOMETAP_MODE=sandbox and leave HOMETAP_MAINNET_ENABLED disabled.");
    if (missing.length) console.error("Missing environment settings:", missing.join(", "));
    return false;
  }
  if (missing.length) {
    console.error("Missing environment settings:", missing.join(", "));
    return false;
  }
  if (!checkout) return true;
  const cap = Number(process.env.HOMETAP_MAX_BRL_MINOR);
  if (!StrKey.isValidEd25519PublicKey(process.env.GAIAN_PAYER_WALLET!)
    || !Number.isSafeInteger(cap) || cap < 2500
    || Buffer.from(process.env.HOMETAP_QR_KEY!, "base64").length !== 32
    || process.env.HOMETAP_PAYER_CODE!.trim().length < 32) {
    console.error("Check the Stellar public account, the 32-byte Base64 QR key, the payer access code, and a BRL cap that allows the R$25 sandbox checkout.");
    return false;
  }
  return true;
}

async function tables(db: Pool) {
  const result = await db.query<{ ready: boolean }>(`
    SELECT to_regclass('hometap_requests') IS NOT NULL
      AND to_regclass('hometap_quotes') IS NOT NULL
      AND to_regclass('hometap_attempts') IS NOT NULL AS ready
  `);
  if (result.rows[0]?.ready !== true) throw new Error("Schema missing");
  console.log("PostgreSQL checkout tables are present.");
}

async function verifyWallet() {
  type Balance = { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string; selling_liabilities?: string; is_authorized?: boolean };
  const address = process.env.GAIAN_PAYER_WALLET!.trim();
  const { balances } = await fromHorizon<{ balances: Balance[] }>("/accounts/" + address);
  const xlm = balances.find(item => item.asset_type === "native");
  const usdc = balances.find(item => item.asset_code === "USDC" && item.asset_issuer === sandboxIssuer);
  if (!xlm || stroops(xlm.balance) <= 0n || !usdc || usdc.is_authorized !== true
    || stroops(usdc.balance) <= stroops(usdc.selling_liabilities ?? "0")) {
    throw new Error("Balance or trustline unavailable");
  }
  console.log("Wallet has Testnet XLM and an authorized, funded Circle USDC trustline. Check the final quote and XLM reserve before signing.");
}

async function verifyGaian() {
  const userId = process.env.GAIAN_PAYER_USER_ID!.trim();
  const result = await gaian<{ markets?: Record<string, { status: string }> }>("/api/v2/users/" + encodeURIComponent(userId) + "/markets");
  if (result.markets?.BR?.status !== "APPROVED") throw new Error("Brazil market not approved");
  const qr = await gaian<{ country: string; currency: string; amount: number; isValid: boolean; beneficiaryName?: string }>(
    "/api/v2/parseQr", { qrString: gaianSandboxQr, country: "BR", userId },
  );
  if (!qr.isValid || qr.country !== "BR" || qr.currency !== "BRL" || qr.amount !== 25 || !qr.beneficiaryName?.trim()) {
    throw new Error("QR terms were not verified");
  }
  console.log("Gaian sandbox authenticated, approved the payer for Brazil, and parsed the R$25 PIX QR.");
}

async function receipt(db: Pool, hash: string) {
  const tx = await fromHorizon<{ hash: string; successful: boolean; ledger: number }>("/transactions/" + hash);
  if (tx.hash !== hash || tx.successful !== true || !Number.isSafeInteger(tx.ledger)) {
    throw new Error("No successful Testnet transaction");
  }
  const query = await db.query<{ order_id: string }>(`
    SELECT a.order_id FROM hometap_attempts a JOIN hometap_requests r ON a.request_id = r.id
    WHERE r.mode = 'sandbox' AND a.state = 'paid' AND a.tx_hash = $1 AND a.completed_at IS NOT NULL
  `, [hash]);
  const orderId = query.rows[0]?.order_id;
  if (!orderId) throw new Error("Completed HomeTap receipt missing");
  const order = await gaian<{ status: number; transactionHash: string }>(
    "/api/v2/orders/" + encodeURIComponent(orderId),
  );
  if (order.status !== 10 || order.transactionHash !== hash) throw new Error("Gaian payout is unconfirmed");
  console.log("Verified HomeTap receipt and Gaian sandbox payout.");
  console.log("Network: Stellar Testnet");
  console.log("Ledger:", tx.ledger);
  console.log("Transaction hash:", tx.hash);
  console.log("Explorer:", explorer + tx.hash);
}

async function run() {
  const args = process.argv.slice(2);
  const networkOnly = args.length === 1 && args[0] === "--network-only";
  const hash = args.length === 2 && args[0] === "--receipt" && /^[0-9a-f]{64}$/i.test(args[1])
    ? args[1].toLowerCase() : undefined;
  if (args.length && !networkOnly && !hash) {
    console.error("Usage: npm run testnet:check -- [--network-only | --receipt <transaction-hash>]");
    return 1;
  }
  try {
    await network();
  } catch {
    console.error("Unable to verify public Stellar Testnet Horizon.");
    return 1;
  }
  if (networkOnly) return 0;
  if (!validConfig(!hash)) return 1;

  const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 });
  try {
    if (hash) {
      try {
        await receipt(db, hash);
        return 0;
      } catch {
        console.error("Receipt check failed. Check the Testnet hash, completed sandbox record, and Gaian order status.");
        return 1;
      }
    }
    const checks = await Promise.allSettled([tables(db), verifyWallet(), verifyGaian()]);
    const messages = [
      "PostgreSQL is unavailable or the checkout schema has not been applied.",
      "Check the linked Testnet wallet, XLM balance, and Circle USDC trustline.",
      "Check Gaian sandbox credentials, the approved Brazil payer, and PIX routing access.",
    ];
    checks.forEach((result, index) => { if (result.status === "rejected") console.error(messages[index]); });
    if (checks.some(result => result.status === "rejected")) return 1;
    console.log("Preflight passed. A Freighter signature and completed receipt are still required.");
    return 0;
  } finally {
    await db.end();
  }
}

run().then(code => { process.exitCode = code; }).catch(() => {
  console.error("Testnet check could not complete.");
  process.exitCode = 1;
});

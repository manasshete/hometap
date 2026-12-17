import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { Pool } from "pg";
import { DemoError } from "./demo";
import { gaian, requirePaymentsEnabled, setting } from "./gaian";
import { paymentMode } from "./mode";
import { lookupLedger, parseSigned, stellar, stroops, validatePayment } from "./stellar";

const hash = (value: string) => createHash("sha256").update(value).digest();
const digest = (value: string) => hash(value).toString("hex");
const newToken = () => randomBytes(32).toString("base64url");
const chainId = 148;
const path = "/api/v2";
let pool: Pool | undefined;

function db() {
  return pool ??= new Pool({ connectionString: setting("DATABASE_URL"), max: 5, connectionTimeoutMillis: 5_000 });
}

function encryptionKey() {
  const key = Buffer.from(setting("HOMETAP_QR_KEY"), "base64");
  if (key.length !== 32) throw new DemoError("QR storage is not configured.", 503);
  return key;
}

function seal(qr: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const bytes = Buffer.concat([cipher.update(qr, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64");
}

function unseal(value: string) {
  const bytes = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

type QrInfo = { isValid: boolean; country: string; currency: string; amount: number; beneficiaryName: string };
type Row = {
  id: string; can_pay: boolean; qr: string; recipient: string; amount_minor: number; expires_at: Date;
};
type Quote = { id: string; debit: string; fee: string };
type State = "reserving" | "signing" | "submitted" | "confirmed" | "paid" | "review";
type Attempt = {
  quote_id: string; payer: string; state: State; order_id: string | null; destination: string | null;
  memo: string | null; xdr: string | null; expires_at: Date | null; tx_hash: string | null;
  completed_at: Date | null; debit: string; fee: string;
};

function brlMinor(amount: number) {
  const minor = Math.round(amount * 100);
  if (typeof amount !== "number" || !Number.isSafeInteger(minor) || minor <= 0 || Math.abs(amount * 100 - minor) > 0.00001) {
    throw new DemoError("Use a PIX QR with a fixed BRL amount.", 422);
  }
  return minor;
}

function approvedPayer(code: unknown, wallet?: unknown) {
  const secret = setting("HOMETAP_PAYER_CODE");
  const address = setting("GAIAN_PAYER_WALLET");
  if (secret.length < 32 || !StrKey.isValidEd25519PublicKey(address)) {
    throw new DemoError("Payer access is not configured.", 503);
  }
  if (typeof code !== "string" || !timingSafeEqual(hash(secret), hash(code)) || (wallet !== undefined && wallet !== address)) {
    throw new DemoError("Use the approved Freighter account and payer access code.", 403);
  }
  return address;
}

async function requestFor(token: string, payerOnly = false) {
  const result = await db().query<Row>(`
    SELECT id, qr, recipient, amount_minor, expires_at, payer_token = $1 AS can_pay
    FROM hometap_requests WHERE mode = $2 AND (payer_token = $1 OR status_token = $1)
  `, [digest(token), paymentMode()]);
  const row = result.rows[0];
  if (!row) throw new DemoError("This request link could not be found.", 404);
  if (payerOnly && !row.can_pay) throw new DemoError("Use the private payer link.", 403);
  return row;
}

async function attemptFor(id: string) {
  const result = await db().query<Attempt>(`
    SELECT a.*, q.debit, q.fee FROM hometap_attempts a
    JOIN hometap_quotes q ON q.id = a.quote_id WHERE a.request_id = $1
  `, [id]);
  return result.rows[0];
}

export async function createLiveRequest(qr: unknown) {
  requirePaymentsEnabled();
  if (typeof qr !== "string" || !qr.startsWith("000201") || qr.length > 2048) {
    throw new DemoError("Choose a fixed-amount PIX QR.", 422);
  }
  const parsed = await gaian<QrInfo>(path + "/parseQr", { country: "BR", qrString: qr, userId: setting("GAIAN_PAYER_USER_ID") });
  if (!parsed.isValid || parsed.country !== "BR" || parsed.currency !== "BRL" || !parsed.beneficiaryName?.trim()) {
    throw new DemoError("Gaian could not verify the PIX beneficiary.", 422);
  }
  const amountMinor = brlMinor(parsed.amount);
  const max = Number(setting("HOMETAP_MAX_BRL_MINOR"));
  if (!Number.isSafeInteger(max) || max < amountMinor) throw new DemoError("This amount is above the payment limit.", 422);
  const payToken = newToken();
  const statusToken = newToken();
  await db().query("INSERT INTO hometap_requests VALUES ($1,$2,$3,$4,$5,$6,$7,now() + interval '10 minutes')",
    [randomUUID(), paymentMode(), digest(payToken), digest(statusToken), seal(qr), parsed.beneficiaryName.trim(), amountMinor]);
  return { payToken, statusToken };
}

export async function quoteLive(token: string, code: unknown, wallet: unknown) {
  requirePaymentsEnabled();
  if (typeof wallet !== "string") throw new DemoError("Connect Freighter to continue.", 422);
  const payer = approvedPayer(code, wallet);
  const request = await requestFor(token, true);
  if (+request.expires_at <= Date.now() || await attemptFor(request.id)) {
    throw new DemoError("This request is no longer open.", 409);
  }
  const userId = setting("GAIAN_PAYER_USER_ID");
  const markets = await gaian<{ markets: Record<string, { status: string }> }>(path + "/users/" + encodeURIComponent(userId) + "/markets");
  if (markets.markets?.BR?.status !== "APPROVED") throw new DemoError("The payer is not approved for Brazil.", 403);

  const quote = await gaian<{
    quoteId: string; fiatAmount: number; fiatCurrency: string; settlementAmount: string;
    settlementCurrency: string; protocolFeeUsd: string; minimumFeeUsd: string; tenantFeeUsd: string;
    chainId: number; expiresAt: string; qrInfo: QrInfo;
  }>(path + "/quote", {
    qrString: unseal(request.qr), country: "BR", amount: request.amount_minor / 100,
    chainId, settlementCurrency: "USDC", fromAddress: payer, userId,
  });
  const expiresAt = Math.min(Date.parse(quote.expiresAt), +request.expires_at);
  if (!quote.quoteId || !(expiresAt > Date.now()) || quote.chainId !== chainId
    || quote.fiatCurrency !== "BRL" || quote.settlementCurrency !== "USDC"
    || brlMinor(quote.fiatAmount) !== request.amount_minor
    || quote.qrInfo?.beneficiaryName?.trim() !== request.recipient
    || stroops(quote.settlementAmount) <= 0n) throw new DemoError("Gaian returned different payment terms.", 409);
  const fee = quote.protocolFeeUsd;
  stroops(fee);
  const minimumFee = quote.minimumFeeUsd;
  const tenantFee = quote.tenantFeeUsd;
  stroops(minimumFee);
  stroops(tenantFee);
  await db().query("INSERT INTO hometap_quotes VALUES ($1,$2,$3,$4,$5)",
    [quote.quoteId, request.id, quote.settlementAmount, fee, new Date(expiresAt)]);
  return { id: quote.quoteId, expiresAt, debit: quote.settlementAmount, fee, minimumFee, tenantFee };
}

function signingDetails(attempt: Attempt) {
  if (attempt.state !== "signing" || !attempt.xdr || !attempt.expires_at || +attempt.expires_at <= Date.now()) {
    throw new DemoError("Check the current payment status before signing.", 409);
  }
  const tx = validateStored(attempt);
  return { xdr: attempt.xdr, payer: attempt.payer, network: stellar().network, feeXlm: String(Number(tx.fee) / 10_000_000) };
}

export async function placeLive(token: string, code: unknown, quoteId: unknown) {
  requirePaymentsEnabled();
  const payer = approvedPayer(code);
  const request = await requestFor(token, true);
  const existing = await attemptFor(request.id);
  if (existing) {
    if (existing.payer !== payer) throw new DemoError("The payer account changed.", 409);
    return signingDetails(existing);
  }
  if (typeof quoteId !== "string") throw new DemoError("Get a fresh quote to continue.", 409);
  const result = await db().query<Quote>(`
    INSERT INTO hometap_attempts (request_id, quote_id, payer, state)
    SELECT q.request_id, q.id, $3, 'reserving' FROM hometap_quotes q
    JOIN hometap_requests r ON r.id = q.request_id
    WHERE q.id = $1 AND q.request_id = $2 AND q.expires_at > now() AND r.expires_at > now()
    ON CONFLICT DO NOTHING
    RETURNING quote_id
  `, [quoteId, request.id, payer]);
  if (!result.rowCount) throw new DemoError("The quote expired or an order is already in progress.", 409);

  try {
    const order = await gaian<{
      orderId: string; chainId: number; depositAddress: string; encodedTransaction: string; memo: string;
      expiresAt: string; settlementAmount: string; settlementCurrency: string;
    }>(path + "/orders", { quoteId });
    const attempt = await attemptFor(request.id);
    const expiresAt = Date.parse(order.expiresAt);
    if (!order.orderId || !order.memo || !(expiresAt > Date.now()) || order.chainId !== chainId
      || order.settlementCurrency !== "USDC" || stroops(order.settlementAmount) !== stroops(attempt.debit)) {
      throw new DemoError("The Gaian order did not match the approved quote.", 502);
    }
    validatePayment(order.encodedTransaction, {
      payer, destination: order.depositAddress, memo: order.memo, debit: attempt.debit, expiresAt,
    });
    await db().query(`
      UPDATE hometap_attempts SET state = 'signing', order_id = $2, destination = $3,
        memo = $4, xdr = $5, expires_at = $6 WHERE request_id = $1
    `, [request.id, order.orderId, order.depositAddress, order.memo, order.encodedTransaction, new Date(expiresAt)]);
    return signingDetails(await attemptFor(request.id));
  } catch {
    await db().query("UPDATE hometap_attempts SET state = 'review' WHERE request_id = $1 AND state = 'reserving'", [request.id]);
    throw new DemoError("This order needs review. HomeTap will not create another payment for this request.", 409);
  }
}

function validateStored(attempt: Attempt) {
  if (!attempt.xdr || !attempt.destination || !attempt.memo || !attempt.expires_at) {
    throw new DemoError("Order details are incomplete.", 409);
  }
  return validatePayment(attempt.xdr, {
    payer: attempt.payer, destination: attempt.destination, memo: attempt.memo,
    debit: attempt.debit, expiresAt: +attempt.expires_at,
  });
}

export async function submitLive(token: string, code: unknown, xdr: unknown) {
  requirePaymentsEnabled();
  const payer = approvedPayer(code);
  const request = await requestFor(token, true);
  const attempt = await attemptFor(request.id);
  if (!attempt || attempt.payer !== payer || typeof xdr !== "string") {
    throw new DemoError("No payable order was found.", 409);
  }
  if (attempt.state !== "signing") return view(request, attempt);
  if (!attempt.expires_at || +attempt.expires_at <= Date.now()) throw new DemoError("The Stellar order expired.", 409);
  const unsigned = validateStored(attempt);
  const tx = parseSigned(xdr, unsigned, payer);
  const txHash = Buffer.from(tx.hash()).toString("hex");
  const result = await db().query(`
    UPDATE hometap_attempts SET state = 'submitted', tx_hash = $2
    WHERE request_id = $1 AND state = 'signing' AND expires_at > now()
  `, [request.id, txHash]);
  if (!result.rowCount) return view(request, await attemptFor(request.id));
  try {
    await stellar().horizon.submitTransaction(tx);
  } catch {
    // A lost response can still mean Stellar accepted the payment. Reconcile this hash only.
  }
  return readLive(token);
}

async function reconcile(request: Row, attempt: Attempt) {
  if (!attempt.order_id || !attempt.tx_hash || (attempt.state !== "submitted" && attempt.state !== "confirmed")) return;
  const claimed = await db().query(`
    UPDATE hometap_attempts SET checked_at = now()
    WHERE request_id = $1 AND state = $2 AND (checked_at IS NULL OR checked_at < now() - interval '8 seconds')
  `, [request.id, attempt.state]);
  if (!claimed.rowCount) return;
  try {
    const orderPath = path + "/orders/" + encodeURIComponent(attempt.order_id);
    let next: State = attempt.state;
    if (attempt.state === "submitted") {
      const ledger = await lookupLedger(attempt.tx_hash);
      if (ledger === "missing" && attempt.expires_at && Date.now() < +attempt.expires_at + 60_000) return;
      if (ledger !== "successful") {
        await db().query("UPDATE hometap_attempts SET state = 'review' WHERE request_id = $1 AND state = 'submitted'", [request.id]);
        return;
      }
      const result = await gaian<{ status: number; transactionHash?: string }>(orderPath + "/verify", { transactionHash: attempt.tx_hash });
      if (result.status === 1 && result.transactionHash === attempt.tx_hash) next = "confirmed";
      if (result.status === 2) next = "review";
    }
    if (next === "confirmed") {
      const result = await gaian<{ status: number; transactionHash?: string; updatedAt: string }>(orderPath);
      if (result.status === 10 && result.transactionHash === attempt.tx_hash) {
        const completed = Date.parse(result.updatedAt);
        await db().query(`
          UPDATE hometap_attempts SET state = 'paid', completed_at = $2 WHERE request_id = $1 AND state = $3
        `, [request.id, new Date(Number.isFinite(completed) ? completed : Date.now()), attempt.state]);
        return;
      }
      if ([20, 21, 22].includes(result.status)) next = "review";
    }
    if (next !== attempt.state) {
      await db().query("UPDATE hometap_attempts SET state = $2 WHERE request_id = $1 AND state = $3",
        [request.id, next, attempt.state]);
    }
  } catch {
    // Leave the current state intact and retry the same order on a future check.
  }
}

function view(request: Row, attempt?: Attempt) {
  let status: State | "open" | "expired" = attempt?.state ?? (+request.expires_at > Date.now() ? "open" : "expired");
  if (status === "signing" && (!attempt?.expires_at || +attempt.expires_at <= Date.now())) status = "review";
  return {
    recipient: request.recipient, location: "Brazil", amountMinor: request.amount_minor,
    currency: "BRL", status, canPay: request.can_pay, expiresAt: +request.expires_at,
    debit: attempt?.debit ?? null, fee: attempt?.fee ?? null,
    verifiedTransactionHash: status === "confirmed" || status === "paid" ? attempt?.tx_hash : null,
    receipt: status === "paid" && attempt?.completed_at && attempt.order_id ? {
      reference: attempt.order_id, completedAt: +attempt.completed_at, transactionHash: attempt.tx_hash,
    } : null,
  };
}

export async function readLive(token: string, refresh = true) {
  const request = await requestFor(token);
  const attempt = await attemptFor(request.id);
  if (refresh && attempt) {
    if (attempt.state === "reserving") {
      await db().query(`UPDATE hometap_attempts SET state = 'review'
        WHERE request_id = $1 AND state = 'reserving' AND reserved_at < now() - interval '2 minutes'`, [request.id]);
    }
    await reconcile(request, attempt);
    return view(request, await attemptFor(request.id));
  }
  return view(request, attempt);
}

export async function reconcilePending(authorization: string | null) {
  const secret = setting("HOMETAP_RECONCILE_CODE");
  if (secret.length < 32 || !authorization || !timingSafeEqual(hash("Bearer " + secret), hash(authorization))) {
    throw new DemoError("Reconciliation access denied.", 403);
  }
  const mode = paymentMode();
  if (mode === "demo") return 0;
  await db().query(`
    UPDATE hometap_attempts a SET state = 'review' FROM hometap_requests r
    WHERE a.request_id = r.id AND r.mode = $1 AND a.state = 'reserving'
      AND a.reserved_at < now() - interval '2 minutes'
  `, [mode]);
  const result = await db().query<Row>(`
    SELECT r.* FROM hometap_attempts a JOIN hometap_requests r ON r.id = a.request_id
    WHERE r.mode = $1 AND a.state IN ('submitted', 'confirmed')
    ORDER BY a.checked_at NULLS FIRST LIMIT 5
  `, [mode]);
  await Promise.all(result.rows.map(async row => {
    const attempt = await attemptFor(row.id);
    if (attempt) await reconcile(row, attempt);
  }));
  return result.rows.length;
}

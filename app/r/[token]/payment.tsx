"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { stellarPassphrases, type PaymentMode } from "../../../lib/mode";
import { presentation, type RequestView } from "../../../lib/request-view";
import { api } from "../../transport";

type Quote = { id: string; expiresAt: number; debit?: string; fee?: string; minimumFee?: string; tenantFee?: string };
type Order = { xdr: string; payer: string; network: string; feeXlm: string };

const stageRank = { open: 0, reserving: 1, signing: 2, submitted: 3, confirmed: 4, paid: 5, expired: 6, review: 7 };
const titles = {
  open: "Review payment", reserving: "Preparing payment", signing: "Waiting for signature",
  submitted: "Checking Stellar payment", confirmed: "PIX payout in progress", paid: "Payment complete",
  expired: "Request expired", review: "Payment needs review",
};

export function Payment({ token, initial, mode }: { token: string; initial: RequestView; mode: PaymentMode }) {
  const path = "/api/requests/" + token;
  const demo = mode === "demo";
  const labels = presentation(mode);
  const [request, setRequest] = useState(initial);
  const [quote, setQuote] = useState<Quote>();
  const [order, setOrder] = useState<Order>();
  const [code, setCode] = useState("");
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lag, setLag] = useState(false);
  const [declined, setDeclined] = useState(false);
  const progress = ["submitted", "confirmed", "paid"].indexOf(request.status);

  function update(current: RequestView) {
    setRequest(previous => stageRank[current.status] >= stageRank[previous.status] ? current : previous);
  }

  useEffect(() => {
    if (["paid", "expired", "review"].includes(request.status)) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const current = await api<RequestView>(path);
        if (active) {
          update(current);
          setLag(false);
        }
      } catch {
        if (active) setLag(true);
      } finally {
        if (active) timeout = setTimeout(poll, 2200);
      }
    }
    timeout = setTimeout(poll, 2200);
    return () => { active = false; clearTimeout(timeout); };
  }, [path, request.status]);

  useEffect(() => {
    if (!quote) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [quote]);

  async function action() {
    setBusy(true);
    setError("");
    try {
      if (demo) {
        if (quote && quote.expiresAt > Date.now()) {
          update(await api<RequestView>(path + "/order", { quoteId: quote.id }));
        } else {
          setQuote(await api<Quote>(path + "/quote", {}));
          setNow(Date.now());
        }
        return;
      }

      if (order && request.status === "signing") {
        const freighter = await import("@stellar/freighter-api");
        const active = await freighter.getNetwork();
        if (active.error || active.networkPassphrase !== order.network) {
          throw new Error("Switch Freighter to " + labels.network + " and try again.");
        }
        const signed = await freighter.signTransaction(order.xdr, { address: order.payer, networkPassphrase: order.network });
        if (signed.error || !signed.signedTxXdr) throw new Error("The wallet did not sign. You can return to the same order.");
        update(await api<RequestView>(path + "/submit", { code, signedXdr: signed.signedTxXdr }));
        setOrder(undefined);
        setCode("");
      } else if (request.status === "signing" || (quote && quote.expiresAt > Date.now())) {
        setOrder(await api<Order>(path + "/order", { code, quoteId: quote?.id }));
        update(await api<RequestView>(path));
      } else {
        const freighter = await import("@stellar/freighter-api");
        const connected = await freighter.isConnected();
        if (!connected.isConnected) throw new Error("Install and unlock the Freighter browser extension.");
        const address = await freighter.requestAccess();
        if (address.error || !address.address) throw new Error("Freighter did not grant access.");
        const active = await freighter.getNetwork();
        const expected = stellarPassphrases[mode === "mainnet" ? "mainnet" : "sandbox"];
        if (active.error || active.networkPassphrase !== expected) throw new Error("Switch Freighter to " + labels.network + " and try again.");
        setQuote(await api<Quote>(path + "/quote", { code, wallet: address.address }));
        setNow(Date.now());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the payment.");
    } finally {
      setBusy(false);
    }
  }

  const seconds = quote ? Math.max(0, Math.ceil((quote.expiresAt - now) / 1000)) : 0;
  const showQuote = request.canPay && (request.status === "open" && seconds > 0 || request.debit && !demo);
  const canAct = request.canPay && (request.status === "open" || request.status === "signing");
  const button = busy ? "Please wait…" : demo ? (seconds ? "Approve simulated payment" : "Get demo quote")
    : request.status === "signing" ? (order ? "Sign and submit in Freighter" : "Resume Freighter payment")
    : seconds ? "Prepare Stellar payment" : "Connect Freighter and get quote";

  return <main className="shell detail">
    <section className="card flow enter">
      <p className="eyebrow">{demo ? "SIMULATED CHECKOUT" : labels.network.toUpperCase()}</p>
      <h1 aria-live="polite">{!request.canPay && request.status === "open" ? "Waiting for your payer" : titles[request.status]}</h1>
      <div className="merchant"><div className="merchant-icon" aria-hidden="true">▦</div><div><strong>{request.recipient}</strong><small>{request.location}</small></div></div>
      <div className="amount"><span>Merchant amount</span><strong>R${(request.amountMinor / 100).toFixed(2)}</strong></div>
      {showQuote && <dl className="terms">
        <div><dt>{demo ? "Demo debit" : "Total USDC transfer"}</dt><dd>{request.debit ?? quote?.debit} USDC</dd></div>
        <div><dt>{demo ? "Included fee" : "Gaian protocol fee"}</dt><dd>{request.fee ?? quote?.fee} {demo ? "USDC" : "USD"}</dd></div>
        {!demo && quote?.minimumFee && request.status === "open" && <div><dt>Gaian minimum fee</dt><dd>{quote.minimumFee} USD</dd></div>}
        {!demo && quote?.tenantFee && request.status === "open" && <div><dt>Tenant fee</dt><dd>{quote.tenantFee} USD</dd></div>}
        {order && request.status === "signing" && <div><dt>Stellar network fee</dt><dd>{order.feeXlm} XLM</dd></div>}
        {request.status === "open" && <div><dt>Quote expires in</dt><dd>{seconds}s</dd></div>}
      </dl>}
      {canAct && (declined
        ? <><p role="status">You declined this request. No approval was sent.</p><button className="button secondary" onClick={() => setDeclined(false)}>Return to review</button></>
        : <>
          {!demo && <label className="payer-code">Payer access code
            <input className="link-input" type="password" value={code} autoComplete="off" onChange={e => setCode(e.target.value)} />
          </label>}
          <button className="button primary" onClick={action} disabled={busy || !demo && !code}>{button}</button>
          {request.status === "open" && <button className="plain" disabled={busy} onClick={() => { setQuote(undefined); setDeclined(true); }}>Decline for now</button>}
        </>)}
      {request.status === "review" && <p className="muted">The order needs reconciliation before another payment can be attempted. Keep this link for reference.</p>}
      {request.status === "open" && !request.canPay && <p className="muted">This page updates after the payer approves the request.</p>}
      {progress >= 0 && <ol className="timeline" aria-label="Payment progress">
        {["Payment submitted", "Ledger confirmation", labels.payout].map((label, index) => <li key={label} className={index <= progress ? "reached" : ""}>
          <span>{label}</span><small>{index > progress ? "Pending" : demo || index === 2 && mode === "sandbox" ? "Simulated" : progress === 0 ? "Checking" : "Complete"}</small>
        </li>)}
      </ol>}
      {request.verifiedTransactionHash && !request.receipt && <a className="button secondary" href={labels.explorer + request.verifiedTransactionHash} target="_blank" rel="noreferrer">View confirmed Stellar transaction ↗</a>}
      {request.receipt && <Link className="button secondary" href={"/receipt/" + token}>Open receipt ↗</Link>}
      {lag && <p className="error" role="status">Status updates paused. Reconnecting…</p>}
      {error && !request.receipt && <p className="error" role="alert">{error}</p>}
    </section>
  </main>;
}

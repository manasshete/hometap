import Link from "next/link";
import { redirect } from "next/navigation";
import { requestPage } from "../../../lib/request-page";
import { presentation } from "../../../lib/request-view";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { initial, mode } = await requestPage(token);
  const back = (initial.canPay ? "/r/" : "/track/") + token;
  if (!initial.receipt) redirect(back);
  const receipt = initial.receipt;
  const labels = presentation(mode);
  return <main className="shell detail"><section className="card flow enter">
    <p className="eyebrow">{mode === "demo" ? "SIMULATION RECEIPT" : labels.network.toUpperCase()}</p>
    <h1>Payment receipt</h1>
    <div className="amount"><span>{initial.recipient}</span><strong>R${(initial.amountMinor / 100).toFixed(2)}</strong></div>
    <dl className="terms">
      <div><dt>Reference</dt><dd>{receipt.reference}</dd></div>
      <div><dt>{labels.payout}</dt><dd>Complete</dd></div>
      <div><dt>Completed</dt><dd>{new Date(receipt.completedAt).toISOString().slice(0, 16).replace("T", " ")} UTC</dd></div>
    </dl>
    {"transactionHash" in receipt && receipt.transactionHash && <a className="button secondary" href={labels.explorer + receipt.transactionHash} target="_blank" rel="noreferrer">View Stellar transaction ↗</a>}
    <Link href={back}>Back to payment</Link>
  </section></main>;
}

import Link from "next/link";

export default function Home() {
  return <main className="shell home">
    <section className="intro enter">
      <p className="eyebrow">PIX REQUESTS · STELLAR USDC</p>
      <h1>Share the checkout.<br /><em>Pay from afar.</em></h1>
      <p className="lead">Turn a merchant PIX QR into a private payment link. Send it to family abroad and follow the payment together.</p>
      <div className="hero-actions">
        <Link className="button primary" href="/request">Create a request <span aria-hidden="true">↗</span></Link>
        <Link className="button secondary" href="/how-it-works">How it works</Link>
      </div>
    </section>
    <section className="showcase enter" aria-label="Example checkout and payer review">
      <div className="showcase-heading"><span>Payment preview</span><span>Sample checkout</span></div>
      <div className="preview-route">
        <div className="preview-node"><span className="preview-icon" aria-hidden="true">▦</span><div><strong>PIX checkout</strong><small>São Paulo, Brazil</small></div><b>R$25.00</b></div>
        <div className="connector" aria-hidden="true"><span /></div>
        <div className="preview-node"><span className="preview-icon wallet-icon" aria-hidden="true">↗</span><div><strong>Freighter</strong><small>Review and sign</small></div><b>USDC</b></div>
      </div>
      <div className="showcase-bottom"><span aria-hidden="true" /> Both people follow the same payment</div>
    </section>
  </main>;
}

import Link from "next/link";

const steps = [
  { title: "Share the checkout", text: "Upload the merchant PIX QR and send the private payer link to your family." },
  { title: "Review and sign", text: "The payer checks the merchant, local total and USDC quote, then signs a Stellar payment in Freighter." },
  { title: "Follow the payout", text: "You can both follow the same payment. HomeTap shows Stellar confirmation and PIX payout separately." },
];

export default function HowItWorks() {
  return <main className="shell guide">
    <div className="intro enter"><p className="eyebrow">HOW IT WORKS</p><h1>One checkout.<br /><em>Two people.</em></h1></div>
    <ol className="guide-grid">{steps.map(step => <li className="card enter" key={step.title}>
      <h2>{step.title}</h2><p className="muted">{step.text}</p>
    </li>)}</ol>
    <Link className="button primary guide-button" href="/request">Create a request ↗</Link>
  </main>;
}

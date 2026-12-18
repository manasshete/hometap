import type { Metadata } from "next";
import Link from "next/link";
import { paymentMode } from "../lib/mode";
import "./styles.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "HomeTap",
  description: "Share a checkout and track the payment together.",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const labels = { demo: "Simulation", sandbox: "Stellar testnet", mainnet: "Stellar mainnet" };

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const mode = paymentMode();
  return <html lang="en"><body>
    <header className="top">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true">↗</span>HomeTap</Link>
      <nav aria-label="Main navigation"><Link href="/request">Create request</Link><Link href="/how-it-works">How it works</Link></nav>
      <span className="mode"><span aria-hidden="true" />{labels[mode]}</span>
    </header>
    {children}
    <footer className="footer"><Link href="/">HomeTap</Link><span aria-hidden="true">·</span>
      {mode === "demo" ? "No funds move in this demo" : mode === "sandbox" ? "PIX payouts are simulated" : "Stellar USDC to PIX"}
    </footer>
  </body></html>;
}

import QRCode from "qrcode";
import { gaianSandboxQr } from "../../lib/sandbox-qr";
import { sampleQr } from "../../lib/sample";
import { RequestForm } from "../request-form";
import { paymentMode } from "../../lib/mode";

export const dynamic = "force-dynamic";

export default async function CreateRequest() {
  const mode = paymentMode();
  const payload = mode === "demo" ? sampleQr : mode === "sandbox" ? gaianSandboxQr : undefined;
  const sample = payload ? {
    payload,
    image: await QRCode.toDataURL(payload, { width: 300, margin: 3 }),
    sandbox: mode === "sandbox",
  } : undefined;
  return <main className="shell home">
    <section className="intro enter">
      <p className="eyebrow">REQUEST A PAYMENT</p>
      <h1>Share your<br /><em>PIX checkout.</em></h1>
      <p className="lead">Upload a fixed-amount merchant QR. Send a private link to your payer and keep a separate link to track it.</p>
    </section>
    <RequestForm sample={sample} />
  </main>;
}

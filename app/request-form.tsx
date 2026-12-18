"use client";

import { useState } from "react";

import { api } from "./transport";

async function decode(file: File) {
  const [bitmap, { default: jsQR }] = await Promise.all([createImageBitmap(file), import("jsqr")]);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(pixels.data, pixels.width, pixels.height)?.data;
  } finally {
    bitmap.close();
  }
}

export function RequestForm({ sample }: { sample?: { image: string; payload: string; sandbox: boolean } }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [links, setLinks] = useState<{ payToken: string; statusToken: string }>();
  const [copied, setCopied] = useState(false);

  async function create(file?: File) {
    setBusy(true);
    setError("");
    try {
      if (file && file.size > 12 * 1024 * 1024) throw new Error("Choose an image under 12 MB.");
      let qr: string | undefined = sample?.payload;
      if (file) {
        try {
          qr = await decode(file);
        } catch {
          throw new Error("This image could not be read. Try a PNG or JPEG.");
        }
      }
      if (!qr) throw new Error("No QR code found. Try a clearer photo.");
      setLinks(await api("/api/requests", { qr }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The request could not be created.");
    } finally {
      setBusy(false);
    }
  }

  const payerLink = links ? new URL("/r/" + links.payToken, window.location.origin).href : "";

  async function share() {
    setError("");
    try {
      if (navigator.share) await navigator.share({ title: "HomeTap payment request", url: payerLink });
      else {
        await navigator.clipboard.writeText(payerLink);
        setCopied(true);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError("Sharing is unavailable. You can select and copy the link below.");
      }
    }
  }

  return <section className="card flow enter">
    {links ? <>
      <p className="eyebrow">REQUEST CREATED</p>
      <h2>Share with your payer</h2>

      <label className="link-label" htmlFor="payer-link">Private payer link</label>
      <input id="payer-link" className="link-input" value={payerLink} readOnly onFocus={e => e.target.select()} />
      <button className="button primary" onClick={share}>{copied ? "Link copied" : "Share payer link"}</button>
      <div className="links">
        <a href={"/track/" + links.statusToken}>Track this request ↗</a>
        <a href={payerLink} target="_blank" rel="noreferrer">Open payer view ↗</a>
      </div>
    </> : <>
      <h2>Create a request</h2>
      <p className="muted">{sample?.sandbox ? "Start with the R$25.00 PIX code published by Gaian for Testnet." : sample ? "Try the R$25.00 sample PIX checkout." : "Choose a fixed-amount PIX checkout QR."}</p>
      {sample && <><div className="qr-panel">
        {/* This locally generated image is already the size needed by the demo. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Sample PIX checkout QR" src={sample.image} width={124} height={124} />
        <div><strong>{sample.sandbox ? "Gaian sandbox PIX" : "Mercado Aurora"}</strong><span>{sample.sandbox ? "Stellar Testnet" : "São Paulo, Brazil"}</span><b>R$25.00</b><a href={sample.image} download="hometap-pix-sample.png">Download sample QR</a></div>
      </div>
      <button className="button primary" disabled={busy} onClick={() => create()}>{busy ? "Reading QR…" : sample.sandbox ? "Use Gaian sandbox QR" : "Use sample QR"} <span aria-hidden="true">↗</span></button></>}
      <div className="input-actions">
        <label className="button secondary">Upload QR image<input type="file" accept="image/*" disabled={busy} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void create(file);
        }} /></label>
        <label className="button secondary">Use camera<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void create(file);
        }} /></label>
      </div>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

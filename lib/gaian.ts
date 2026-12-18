import { createHmac, randomUUID } from "node:crypto";
import { DemoError } from "./demo";
import { paymentMode } from "./mode";

export function setting(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new DemoError("Live payments are not configured.", 503);
  return value;
}

export function requirePaymentsEnabled() {
  if (paymentMode() === "mainnet" && process.env.HOMETAP_MAINNET_ENABLED !== "true") {
    throw new DemoError("Mainnet payments are currently disabled.", 503);
  }
}

export async function gaian<T>(path: string, payload?: Record<string, unknown>): Promise<T> {
  const mode = paymentMode();
  if (mode === "demo") {
    throw new DemoError("Live payments are currently disabled.", 503);
  }
  const url = mode === "sandbox" ? "https://sandbox.gaian.network" : "https://api.gaian.network";
  const key = setting("GAIAN_KEY");
  const method = payload ? "POST" : "GET";
  const body = payload ? JSON.stringify(Object.fromEntries(Object.entries(payload).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0))) : "";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", setting("GAIAN_SECRET"))
    .update(key + method + path + body + timestamp).digest("base64").replaceAll("+", "-").replaceAll("/", "_");
  let response: Response;
  try {
    response = await fetch(url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Gaian-Key": key,
        "X-Gaian-Signature": signature,
        "X-Gaian-Timestamp": timestamp,
        "X-Request-ID": randomUUID(),
      },
      body: payload ? body : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new DemoError("Gaian did not respond. Check the payment status before taking further action.", 503);
  }
  if (!response.ok) {
    if (response.status === 400 || response.status === 422) {
      throw new DemoError("Gaian could not accept these payment details.", 422);
    }
    if (response.status === 403) throw new DemoError("Gaian denied access to this payment.", 403);
    throw new DemoError("Gaian could not complete this operation.", 502);
  }
  const envelope = await response.json() as { data?: T; success?: boolean };
  if (!envelope.data || envelope.success === false) throw new DemoError("Gaian returned an incomplete response.", 502);
  return envelope.data;
}

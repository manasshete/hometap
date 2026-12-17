export type PaymentMode = "demo" | "sandbox" | "mainnet";
export function paymentMode(): PaymentMode {
  const mode = process.env.HOMETAP_MODE || "demo";
  if (mode === "demo" || mode === "sandbox" || mode === "mainnet") return mode;
  throw new Error("Invalid HOMETAP_MODE.");
}

export const stellarPassphrases = {
  sandbox: "Test SDF Network ; September 2015",
  mainnet: "Public Global Stellar Network ; September 2015",
} as const;

export type PaymentMode = "demo" | "sandbox" | "mainnet";
export function paymentMode(): PaymentMode {
  const mode = process.env.HOMETAP_MODE || "demo";
  if (mode === "demo" || mode === "sandbox" || mode === "mainnet") return mode;
  throw new Error("Invalid HOMETAP_MODE.");
}

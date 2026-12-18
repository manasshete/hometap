import type { PaymentMode } from "./mode";

export type RequestView = {
  recipient: string;
  location: string;
  amountMinor: number;
  status: "open" | "expired" | "reserving" | "signing" | "submitted" | "confirmed" | "paid" | "review";
  canPay: boolean;
  expiresAt: number;
  debit: string | null;
  fee: string | null;
  verifiedTransactionHash?: string | null;
  receipt: { reference: string; completedAt: number; transactionHash?: string | null } | null;
};

export function presentation(mode: PaymentMode) {
  return {
    network: mode === "mainnet" ? "Stellar mainnet" : "Stellar testnet",
    payout: mode === "mainnet" ? "PIX payout" : "Simulated PIX payout",
    explorer: mode === "mainnet" ? "https://stellar.expert/explorer/public/tx/" : "https://stellar.expert/explorer/testnet/tx/",
  };
}

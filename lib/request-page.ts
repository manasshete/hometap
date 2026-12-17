import { notFound } from "next/navigation";
import { DemoError, readRequest } from "./demo";
import { readLive } from "./live";
import { paymentMode } from "./mode";

export async function requestPage(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  const mode = paymentMode();
  try {
    const initial = mode === "demo" ? readRequest(token) : await readLive(token, false);
    return { initial, mode };
  } catch (error) {
    if (error instanceof DemoError && error.status === 404) notFound();
    throw error;
  }
}

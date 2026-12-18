import { approve, createQuote, createRequest, DemoError, readRequest } from "../../../../lib/demo";
import { createLiveRequest, placeLive, quoteLive, readLive, submitLive } from "../../../../lib/live";
import { paymentMode } from "../../../../lib/mode";

export const runtime = "nodejs";

type Context = { params: Promise<{ segments?: string[] }> };
const isToken = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function failure(error: unknown) {
  if (error instanceof DemoError) return json({ error: error.message }, error.status);
  console.error("HomeTap operation failed", error instanceof Error ? error.name : "UnknownError");
  return json({ error: "HomeTap could not process this request. Check the status before retrying." }, 500);
}

export async function GET(_request: Request, context: Context) {
  const { segments = [] } = await context.params;
  if (segments.length !== 1 || !isToken(segments[0])) return json({ error: "Unknown endpoint." }, 404);
  try {
    return json(paymentMode() === "demo" ? readRequest(segments[0]) : await readLive(segments[0]));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, context: Context) {
  const { segments = [] } = await context.params;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return json({ error: "Send a JSON body." }, 415);
  }
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 8192) return json({ error: "This payload is too large." }, 413);
    const parsed = JSON.parse(raw);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error();
    body = parsed;
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  try {
    const demo = paymentMode() === "demo";
    if (segments.length === 0) return json(demo ? createRequest(body.qr) : await createLiveRequest(body.qr), 201);
    if (segments.length !== 2 || !isToken(segments[0])) return json({ error: "Unknown endpoint." }, 404);
    const [token, action] = segments;
    if (action === "quote") return json(demo ? createQuote(token) : await quoteLive(token, body.code, body.wallet));
    if (action === "order") return json(demo ? approve(token, body.quoteId) : await placeLive(token, body.code, body.quoteId));
    if (action === "submit" && !demo) return json(await submitLive(token, body.code, body.signedXdr));
    return json({ error: "Unknown endpoint." }, 404);
  } catch (error) {
    return failure(error);
  }
}

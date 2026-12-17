import { DemoError } from "../../../lib/demo";
import { reconcilePending } from "../../../lib/live";

export async function POST(request: Request) {
  try {
    const count = await reconcilePending(request.headers.get("authorization"));
    return Response.json({ checked: count }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof DemoError ? error.status : 500;
    return Response.json({ error: "Could not run reconciliation." }, { status, headers: { "Cache-Control": "no-store" } });
  }
}

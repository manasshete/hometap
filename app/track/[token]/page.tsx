import { redirect } from "next/navigation";
import { requestPage } from "../../../lib/request-page";
import { Payment } from "../../r/[token]/payment";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { initial, mode } = await requestPage(token);
  if (initial.canPay) redirect("/r/" + token);
  return <Payment token={token} initial={initial} mode={mode} />;
}

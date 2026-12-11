import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { QrCode } from "@/components/finance/qr-code";
import { ReceiveClient } from "./receive-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receive" };

export default async function ReceivePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const publicUrl = `${BRAND.url.replace(/\/$/, "")}/pay/${user.tag}`;
  const qr = await QrCode({ value: publicUrl, label: `DamFi receive link for @${user.tag}`, size: 156 });
  return <ReceiveClient tag={user.tag} email={user.email} qr={qr} publicUrl={publicUrl} />;
}

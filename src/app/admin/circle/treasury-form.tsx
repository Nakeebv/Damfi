"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/components/ui/client";

export function RegisterTreasuryForm() {
  const router = useRouter();
  const [circleWalletId, setCircleWalletId] = useState("");
  const [blockchain, setBlockchain] = useState("ETH-SEPOLIA");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api("/api/admin/circle/treasury", {
        method: "POST",
        body: { action: "register", circleWalletId, blockchain, label, asset: "USDC" },
      });
      setCircleWalletId("");
      setLabel("");
      setMessage("Treasury registered inactive. Verify the Circle balance, then activate it.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 border border-[var(--line)] bg-[var(--surface)] p-4 md:grid-cols-[1.4fr_0.7fr_0.9fr_auto]">
      <label className="text-[0.75rem] text-ink-muted">
        Circle wallet ID
        <Input className="mt-1" value={circleWalletId} onChange={(e) => setCircleWalletId(e.target.value)} placeholder="Circle wallet UUID" required />
      </label>
      <label className="text-[0.75rem] text-ink-muted">
        Network
        <select className="mt-1 h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem]" value={blockchain} onChange={(e) => setBlockchain(e.target.value)}>
          {["ETH-SEPOLIA", "BASE-SEPOLIA", "MATIC-AMOY", "ARB-SEPOLIA", "OP-SEPOLIA", "SOL-DEVNET"].map((chain) => <option key={chain}>{chain}</option>)}
        </select>
      </label>
      <label className="text-[0.75rem] text-ink-muted">
        Label
        <Input className="mt-1" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="DamFi Ethereum treasury" />
      </label>
      <div className="flex items-end">
        <Button type="submit" loading={busy} disabled={busy}>Register treasury</Button>
      </div>
      {message ? <p className="text-[0.75rem] text-positive md:col-span-4">{message}</p> : null}
      {error ? <p className="text-[0.75rem] text-negative md:col-span-4">{error}</p> : null}
    </form>
  );
}

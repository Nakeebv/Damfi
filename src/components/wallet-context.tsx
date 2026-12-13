"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { AssetCode } from "@/lib/assets";
import type { Capabilities } from "@/lib/capabilities";
import type { ReceivingPolicy } from "@/lib/receiving";
import type { Rates } from "@/lib/rates";
import { api } from "@/components/ui/client";

export type TxRow = {
  id: string;
  kind: string;
  asset: AssetCode;
  amount: string;
  fee: string;
  status: string;
  title: string;
  counterparty: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
};

export type VirtualAccount = {
  id: string;
  currency: "USD" | "EUR";
  rail: string;
  accountNumber: string;
  bankCode: string | null;
  bankName: string | null;
  holderName: string | null;
  bankAddress: string | null;
  related: { rail?: string; accountNumber?: string; bankCode?: string }[];
  provider?: "noah" | string;
  status?: string;
};

export type WalletData = {
  user: { id: string; fullName: string; email: string; tag: string; country: string; kycStatus: string };
  capabilities: Capabilities;
  receivingPolicies: Record<"USD" | "EUR", ReceivingPolicy>;
  market: Rates;
  totalUsd: number | null;
  availableTotalUsd: number | null;
  balances: Record<AssetCode, number>;
  ledgerBalances: Record<AssetCode, number>;
  reservedBalances: Record<AssetCode, number>;
  balanceSource: "ledger";
  cryptoBalances: Record<string, number>;
  accounts: VirtualAccount[];
  recent: TxRow[];
};

type Ctx = { wallet: WalletData | null; error: string | null; loading: boolean; reload: () => Promise<void> };

const WalletCtx = createContext<Ctx>({ wallet: null, error: null, loading: true, reload: async () => {} });

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const next = await api<WalletData>("/api/wallet");
      setWallet(next);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Subscribing to account state from the server is the purpose of this
    // effect; the first setState happens only after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    const interval = window.setInterval(reload, 45_000);
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  return <WalletCtx.Provider value={{ wallet, error, loading, reload }}>{children}</WalletCtx.Provider>;
}

export const useWallet = () => useContext(WalletCtx);
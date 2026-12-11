"use client";

import { cn } from "@/lib/utils";
import { ASSETS, fmtAmount, type AssetCode } from "@/lib/assets";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AssetMark } from "./asset-mark";

export function AssetSelect({
  value,
  onChange,
  assets,
  balances,
  id,
  className,
  size = "default",
  disabled,
}: {
  value: AssetCode;
  onChange: (a: AssetCode) => void;
  assets: AssetCode[];
  balances?: Record<AssetCode, number>;
  id?: string;
  className?: string;
  size?: "default" | "sm";
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AssetCode)} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={cn("w-full", className)} aria-label="Choose asset">
        <SelectValue>
          <AssetMark asset={value} size={size === "sm" ? 20 : 24} />
          <span className="font-medium">{ASSETS[value].code}</span>
          <span className="hidden text-ink-muted sm:inline">· {ASSETS[value].name}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {assets.map((a) => (
          <SelectItem key={a} value={a} className="py-2">
            <span className="flex w-full items-center gap-2.5">
              <AssetMark asset={a} size={24} />
              <span className="flex flex-col">
                <span className="text-[0.875rem] font-medium">{ASSETS[a].code}</span>
                <span className="text-[0.6875rem] text-ink-muted">{ASSETS[a].name}</span>
              </span>
              {balances ? (
                <span className="num ml-auto pl-4 text-[0.75rem] text-ink-muted">{fmtAmount(balances[a], a)}</span>
              ) : null}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

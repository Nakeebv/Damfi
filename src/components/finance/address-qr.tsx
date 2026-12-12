"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Image from "next/image";

/** Client-side QR for a provider-returned address. The value is never fetched. */
export function AddressQr({ value, label, size = 128 }: { value: string; label: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      margin: 1,
      errorCorrectionLevel: "M",
      width: size * 2,
      color: { dark: "#0f1f17", light: "#ffffffff" },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);
  if (!src) return <div className="skeleton" style={{ width: size, height: size }} aria-hidden />;
  return <Image src={src} width={size} height={size} unoptimized alt={`QR code for ${label}`} className="border border-[var(--line)] bg-white p-1" />;
}

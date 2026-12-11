import QRCode from "qrcode";

/**
 * Server-rendered QR for a DamFi receive link. Generated locally — the
 * payload never leaves the deployment. Rendered as inline SVG so it inherits
 * the current colour and stays crisp at any density.
 */
export async function QrCode({
  value,
  size = 148,
  label,
  className,
}: {
  value: string;
  size?: number;
  label: string;
  className?: string;
}) {
  const svg = await QRCode.toString(value, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0f1f17ff", light: "#00000000" },
  });
  return (
    <div
      className={className}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`QR code: ${label}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * A QR code drawn as plain SVG squares (no images, so the strict CSP is fine).
 * Quiet zone of 4 modules as the standard asks. Error correction M.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const cells = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    const dark: [number, number][] = [];
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) dark.push([col, row]);
      }
    }
    return { count, dark };
  }, [value]);
  const size = cells.count + 8;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-44 rounded-lg bg-white"
    >
      <rect width={size} height={size} fill="#fff" />
      {cells.dark.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x + 4}
          y={y + 4}
          width={1}
          height={1}
          fill="#000"
        />
      ))}
    </svg>
  );
}

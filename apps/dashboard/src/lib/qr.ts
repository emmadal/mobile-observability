import 'server-only';

import QRCode from 'qrcode';

/**
 * A QR code as one SVG path (dark modules merged into horizontal runs), so it
 * renders with attributes only: no canvas, no data: image, no inline style,
 * and no QR library in the browser bundle.
 */
export function qrPath(text: string): { size: number; d: string } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const { size } = modules;
  let d = '';
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!modules.get(y, x)) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && modules.get(y, x)) x++;
      d += `M${start} ${y}h${x - start}v1h-${x - start}z`;
    }
  }
  return { size, d };
}

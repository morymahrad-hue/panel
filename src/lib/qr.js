/**
 * QR code helpers built on the vendored QR encoder.
 *
 * The panel renders QR codes as SVG strings, so nothing has to be generated on
 * the client and the output stays crisp at any size (and prints well).
 */

import qrcode from '../vendor/qrcode.mjs';

// Make the encoder UTF-8 aware so Persian remarks inside config links survive.
qrcode.stringToBytes = function stringToBytesUtf8(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
  }
  return bytes;
};

/**
 * @param {string} text
 * @param {{ecc?: 'L'|'M'|'Q'|'H', margin?: number, scale?: number, dark?: string, light?: string}} opts
 * @returns {string} SVG markup
 */
export function qrSvg(text, opts = {}) {
  const ecc = opts.ecc || 'M';
  const margin = opts.margin ?? 2;
  const scale = opts.scale ?? 8;
  const dark = opts.dark || '#000000';
  const light = opts.light || '#ffffff';

  const qr = qrcode(0, ecc); // 0 => pick the smallest version that fits
  qr.addData(String(text || ''), 'Byte');
  qr.make();

  const count = qr.getModuleCount();
  const size = (count + margin * 2) * scale;
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!qr.isDark(row, col)) continue;
      const x = (col + margin) * scale;
      const y = (row + margin) * scale;
      path += `M${x} ${y}h${scale}v${scale}h-${scale}z`;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="${light}"/>` +
    `<path d="${path}" fill="${dark}"/>` +
    `</svg>`
  );
}

/** PNG would need a rasteriser; SVG is served with the right content type. */
export function qrResponse(text, opts = {}) {
  return new Response(qrSvg(text, opts), {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

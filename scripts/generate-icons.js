'use strict';

/**
 * Generates crisp installable PWA PNG icons (192x192 and 512x512) using only
 * Node.js built-in modules (fs, path, zlib) — zero external dependencies.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function renderIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);

  function setPx(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    if (a === 255) {
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = 255;
      return;
    }
    const alpha = a / 255;
    pixels[idx] = Math.round(pixels[idx] * (1 - alpha) + r * alpha);
    pixels[idx + 1] = Math.round(pixels[idx + 1] * (1 - alpha) + g * alpha);
    pixels[idx + 2] = Math.round(pixels[idx + 2] * (1 - alpha) + b * alpha);
    pixels[idx + 3] = 255;
  }

  function fillRect(x0, y0, w, h, r, g, b, a = 255) {
    const ix0 = Math.round(x0);
    const iy0 = Math.round(y0);
    const ix1 = Math.round(x0 + w);
    const iy1 = Math.round(y0 + h);
    for (let y = iy0; y < iy1; y++) {
      for (let x = ix0; x < ix1; x++) {
        setPx(x, y, r, g, b, a);
      }
    }
  }

  function drawLine(x1, y1, x2, y2, thickness, r, g, b, a) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    const rad = thickness / 2;
    const minX = Math.floor(Math.min(x1, x2) - rad - 1);
    const maxX = Math.ceil(Math.max(x1, x2) + rad + 1);
    const minY = Math.floor(Math.min(y1, y2) - rad - 1);
    const maxY = Math.ceil(Math.max(y1, y2) + rad + 1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq));
        const px = x1 + t * dx;
        const py = y1 + t * dy;
        const dist = Math.hypot(x - px, y - py);
        if (dist <= rad) {
          setPx(x, y, r, g, b, a);
        }
      }
    }
  }

  fillRect(0, 0, size, size, 15, 41, 66, 255);
  const s = size / 512;
  fillRect(88 * s, 96 * s, 336 * s, 260 * s, 27, 69, 109, 255);
  drawLine(122 * s, 240 * s, 226 * s, 134 * s, 14 * s, 154, 209, 255, 135);
  drawLine(162 * s, 268 * s, 232 * s, 198 * s, 9 * s, 154, 209, 255, 95);
  drawLine(292 * s, 256 * s, 386 * s, 166 * s, 14 * s, 154, 209, 255, 135);
  const fw = 22 * s;
  fillRect(80 * s, 88 * s, 352 * s, fw, 245, 176, 65, 255);
  fillRect(80 * s, 344 * s, 352 * s, fw, 245, 176, 65, 255);
  fillRect(80 * s, 88 * s, fw, 278 * s, 245, 176, 65, 255);
  fillRect(410 * s, 88 * s, fw, 278 * s, 245, 176, 65, 255);
  fillRect(245 * s, 88 * s, 20 * s, 278 * s, 245, 176, 65, 255);
  fillRect(112 * s, 408 * s, 288 * s, 22 * s, 255, 255, 255, 230);
  fillRect(112 * s, 444 * s, 180 * s, 18 * s, 245, 176, 65, 230);

  const rowSize = size * 4;
  const raw = Buffer.alloc((rowSize + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (rowSize + 1)] = 0;
    pixels.copy(raw, y * (rowSize + 1) + 1, y * rowSize, (y + 1) * rowSize);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  const filePath = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(filePath, renderIcon(size));
  console.log(`Generated ${filePath}`);
}

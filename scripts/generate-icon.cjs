const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIconPixels(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size;

  function setPx(x, y, r, g, b, a = 255) {
    if (x < 0 || y < 0 || x >= s || y >= s) return;
    const idx = (y * s + x) * 4;
    const alpha = a / 255;
    const inv = 1 - alpha;
    buf[idx] = Math.round(r * alpha + buf[idx] * inv);
    buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
    buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
    buf[idx + 3] = Math.min(255, Math.round(a + buf[idx + 3] * inv));
  }

  const margin = s * 0.06;
  const radius = s * 0.2;
  const border = Math.max(2, s * 0.032);

  function roundedRectSDF(x, y, x0, y0, x1, y1, r) {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hx = (x1 - x0) / 2 - r;
    const hy = (y1 - y0) / 2 - r;
    const qx = Math.abs(x - cx) - hx;
    const qy = Math.abs(y - cy) - hy;
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inn = Math.min(Math.max(qx, qy), 0);
    return out + inn - r;
  }

  // Background rounded dark obsidian square with crisp blue accent frame
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const d = roundedRectSDF(x + 0.5, y + 0.5, margin, margin, s - margin, s - margin, radius);
      if (d <= 0.5) {
        const cov = Math.min(1, Math.max(0, 0.5 - d));
        const grad = y / s;
        let r = Math.round(14 + grad * 12);
        let g = Math.round(20 + grad * 14);
        let b = Math.round(32 + grad * 20);

        if (d > -border) {
          // Electric cyan-blue border
          r = 88;
          g = 166;
          b = 255;
        }
        setPx(x, y, r, g, b, Math.round(cov * 255));
      }
    }
  }

  // Draw bold geometric "M" + Markdown downward arrow mark
  function distToSegment(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  }

  const strokeW = s * 0.058;
  const segments = [
    // Bold M
    [0.24 * s, 0.72 * s, 0.24 * s, 0.30 * s],
    [0.24 * s, 0.30 * s, 0.44 * s, 0.54 * s],
    [0.44 * s, 0.54 * s, 0.64 * s, 0.30 * s],
    [0.64 * s, 0.30 * s, 0.64 * s, 0.72 * s],
  ];

  const arrowSegs = [
    // Downward markdown arrow on right
    [0.79 * s, 0.30 * s, 0.79 * s, 0.68 * s],
    [0.70 * s, 0.57 * s, 0.79 * s, 0.70 * s],
    [0.88 * s, 0.57 * s, 0.79 * s, 0.70 * s],
  ];

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      let minM = 1e9;
      for (const [ax, ay, bx, by] of segments) {
        minM = Math.min(minM, distToSegment(x + 0.5, y + 0.5, ax, ay, bx, by));
      }
      if (minM < strokeW + 1) {
        const a = Math.min(1, Math.max(0, strokeW + 0.5 - minM));
        setPx(x, y, 236, 244, 255, Math.round(a * 255));
      }

      let minA = 1e9;
      for (const [ax, ay, bx, by] of arrowSegs) {
        minA = Math.min(minA, distToSegment(x + 0.5, y + 0.5, ax, ay, bx, by));
      }
      if (minA < strokeW * 0.85 + 1) {
        const a = Math.min(1, Math.max(0, strokeW * 0.85 + 0.5 - minA));
        setPx(x, y, 88, 166, 255, Math.round(a * 255));
      }
    }
  }

  return encodePng(size, size, buf);
}

function buildIco(sizes) {
  const pngs = sizes.map((sz) => ({ size: sz, data: renderIconPixels(sz) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type ICO
  header.writeUInt16LE(pngs.length, 4);

  const dirEntries = [];
  let offset = 6 + pngs.length * 16;

  for (const { size, data } of pngs) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngs.map((p) => p.data)]);
}

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });
const icoBuffer = buildIco([256, 64, 48, 32, 16]);
const icoPath = path.join(outDir, 'icon.ico');
fs.writeFileSync(icoPath, icoBuffer);
console.log(`Generated ${icoPath} (${(icoBuffer.length / 1024).toFixed(1)} KB)`);

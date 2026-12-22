const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const SIZE = 256;
const SS = 4;

const BG = [31, 33, 48];
const BORDER = [61, 66, 92];
const BAR = [232, 234, 240];
const CHECK = [46, 204, 113];

function insideRoundedRect(px, py, x, y, w, h, r) {
  const nx = Math.max(x + r, Math.min(px, x + w - r));
  const ny = Math.max(y + r, Math.min(py, y + h - r));
  const dx = px - nx;
  const dy = py - ny;
  return dx * dx + dy * dy <= r * r;
}

function distToSeg(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)));
  const x = ax + t * abx;
  const y = ay + t * aby;
  return Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
}

function roundedBar(px, py, x, y, w, h, r) {
  return insideRoundedRect(px, py, x, y, w, h, r);
}

function sample(px, py) {
  if (!insideRoundedRect(px, py, 4, 4, SIZE - 8, SIZE - 8, 46)) {
    return [0, 0, 0, 0];
  }
  if (!insideRoundedRect(px, py, 8, 8, SIZE - 16, SIZE - 16, 42)) {
    return [...BORDER, 255];
  }

  const bars = [
    [58, 58, 96, 10],  // top list row
    [58, 78, 66, 10],
    [58, 98, 82, 10]
  ];
  for (const [bx, by, bw] of bars) {
    if (roundedBar(px, py, bx, by, bw, 10, 5)) return [...BAR, 235];
  }

  const d = Math.min(
    distToSeg(px, py, 78, 140, 118, 178),
    distToSeg(px, py, 118, 178, 184, 92)
  );
  if (d <= 18) return [...CHECK, 255];

  return [...BG, 255];
}

function render() {
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = sample(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
          r += c[0]; g += c[1]; b += c[2]; a += c[3];
        }
      }
      const n = SS * SS;
      const o = (y * SIZE + x) * 4;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
      out[o + 3] = Math.round(a / n);
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function png(rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
  for (let y = 0; y < SIZE; y++) {
    raw[y * (SIZE * 4 + 1)] = 0;
    rgba.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function ico(pngData) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);   // reserved
  header.writeUInt16LE(1, 2);   // type: icon
  header.writeUInt16LE(1, 4);   // count
  header[6] = 0;                // width 256
  header[7] = 0;                // height 256
  header[8] = 0;                // colors
  header[9] = 0;                // reserved
  header.writeUInt16LE(1, 10);  // planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(pngData.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, pngData]);
}

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });
const pngData = png(render());
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico(pngData));
fs.writeFileSync(path.join(outDir, 'icon.png'), pngData);
console.log('wrote build/icon.ico and build/icon.png');
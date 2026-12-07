'use strict';

/**
 * 生成应用图标（不依赖任何图形库，纯 Node 计算 + PNG 编码）
 * 设计：深色圆角底 + 薄荷色月牙，呼应「拾影」
 * 用法：node scripts/make-icon.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ------------------------------- PNG 编码 -------------------------------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* -------------------------------- 绘制 ---------------------------------- */

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const mix = (a, b, t) => a + (b - a) * t;

function roundedRectSDF(x, y, w, h, r) {
  const qx = Math.abs(x - w / 2) - (w / 2 - r);
  const qy = Math.abs(y - h / 2) - (h / 2 - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const S = size;
  const cx = 0.46 * S;
  const cy = 0.44 * S;
  const rMoon = 0.285 * S;
  const cx2 = 0.585 * S;
  const cy2 = 0.545 * S;
  const rMoon2 = 0.255 * S;
  const bgR = 0.225 * S;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // 底色：纵向渐变 + 左上角微光
      const t = y / S;
      let r = mix(18, 7, t);
      let g = mix(27, 11, t);
      let b = mix(23, 9, t);
      const glow = Math.max(0, 1 - Math.hypot(x - 0.2 * S, y - 0.1 * S) / (0.85 * S));
      r += glow * 12;
      g += glow * 26;
      b += glow * 20;

      // 月牙：大圆减去偏移圆
      const dA = Math.hypot(x - cx, y - cy) - rMoon;
      const dB = Math.hypot(x - cx2, y - cy2) - rMoon2;
      const moonMask = smoothstep(1.4, -1.4, dA) * smoothstep(-1.4, 1.4, dB);

      if (moonMask > 0.001) {
        // 月亮内部：从左上到右下的薄荷渐变
        const k = Math.min(1, Math.max(0, ((x - cx) / rMoon + (y - cy) / rMoon) * 0.34 + 0.5));
        const mr = mix(210, 122, k);
        const mg = mix(245, 196, k);
        const mb = mix(226, 158, k);
        r = mix(r, mr, moonMask);
        g = mix(g, mg, moonMask);
        b = mix(b, mb, moonMask);
      }

      // 月亮外发光
      if (dA > 0 && dA < 0.09 * S) {
        const halo = (1 - dA / (0.09 * S)) ** 2 * 0.22;
        r += halo * 90;
        g += halo * 190;
        b += halo * 150;
      }

      // 圆角矩形遮罩（外部透明）
      const dRect = roundedRectSDF(x, y, S, S, bgR);
      const alpha = smoothstep(1.2, -1.2, dRect);

      const i = (y * S + x) * 4;
      buf[i] = Math.min(255, Math.round(r));
      buf[i + 1] = Math.min(255, Math.round(g));
      buf[i + 2] = Math.min(255, Math.round(b));
      buf[i + 3] = Math.round(alpha * 255);
    }
  }
  return encodePNG(S, S, buf);
}

const outDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [1024, 512, 256]) {
  const file = path.join(outDir, size === 1024 ? 'icon.png' : `icon-${size}.png`);
  fs.writeFileSync(file, render(size));
  console.log('生成', file);
}

// Procedural thermal-dithered monochrome stickers + photo dithering

export interface StickerDef {
  id: string;
  label: string;
  draw: (ctx: CanvasRenderingContext2D, s: number) => void;
}

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [42, 79, 166];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/** Applies thermal Bayer dithering tinted to `inkHex` onto an imageData buffer. */
export function ditherImageData(
  img: ImageData,
  inkHex: string,
  transparentBg: boolean
): ImageData {
  const [ir, ig, ib] = hexToRgb(inkHex);
  const { width, height, data } = img;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (transparentBg && a < 28) {
        data[idx + 3] = 0;
        continue;
      }
      const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
      const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
      const isInk = lum < threshold * 0.92 + 0.04;
      if (isInk) {
        data[idx] = ir;
        data[idx + 1] = ig;
        data[idx + 2] = ib;
        data[idx + 3] = transparentBg ? Math.min(245, a) : 240;
      } else if (transparentBg) {
        data[idx + 3] = 0;
      } else {
        data[idx] = 250;
        data[idx + 1] = 249;
        data[idx + 2] = 246;
        data[idx + 3] = 255;
      }
    }
  }
  return img;
}

export function renderDitheredSticker(
  sticker: StickerDef,
  inkHex: string,
  size = 96
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  sticker.draw(ctx, size);
  ctx.restore();

  const img = ctx.getImageData(0, 0, size, size);
  ditherImageData(img, inkHex, true);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function renderDitheredPhoto(
  imgEl: HTMLImageElement,
  inkHex: string,
  targetWidth = 280
): HTMLCanvasElement {
  const ratio = imgEl.naturalHeight / Math.max(1, imgEl.naturalWidth);
  const w = targetWidth;
  const h = Math.round(targetWidth * Math.min(1.25, Math.max(0.55, ratio)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Draw cover-fitted grayscale-ready photo
  const scale = Math.max(w / imgEl.naturalWidth, h / imgEl.naturalHeight);
  const dw = imgEl.naturalWidth * scale;
  const dh = imgEl.naturalHeight * scale;
  ctx.drawImage(imgEl, (w - dw) / 2, (h - dh) / 2, dw, dh);

  const img = ctx.getImageData(0, 0, w, h);
  ditherImageData(img, inkHex, false);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function shadedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#c8c8c8');
  g.addColorStop(0.55, '#686868');
  g.addColorStop(1, '#1a1a1a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

export const STICKERS: StickerDef[] = [
  {
    id: 'clover',
    label: 'Four-leaf clover',
    draw: (ctx, s) => {
      const c = s / 2;
      const r = s * 0.19;
      const offsets = [
        [-r * 0.85, -r * 0.85],
        [r * 0.85, -r * 0.85],
        [-r * 0.85, r * 0.85],
        [r * 0.85, r * 0.85],
      ];
      for (const [ox, oy] of offsets) {
        shadedCircle(ctx, c + ox, c + oy - s * 0.04, r);
      }
      ctx.strokeStyle = '#333';
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c, c + s * 0.12);
      ctx.quadraticCurveTo(c + s * 0.06, s * 0.8, c - s * 0.05, s * 0.9);
      ctx.stroke();
    },
  },
  {
    id: 'ipod',
    label: 'Classic music player',
    draw: (ctx, s) => {
      const w = s * 0.5;
      const h = s * 0.78;
      const x = (s - w) / 2;
      const y = (s - h) / 2;
      ctx.fillStyle = '#757575';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, s * 0.07);
      ctx.fill();
      ctx.strokeStyle = '#1d1d1d';
      ctx.lineWidth = s * 0.03;
      ctx.stroke();
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(x + w * 0.12, y + h * 0.09, w * 0.76, h * 0.34);
      ctx.fillStyle = '#222';
      ctx.fillRect(x + w * 0.2, y + h * 0.16, w * 0.6, h * 0.07);
      ctx.fillStyle = '#484848';
      ctx.beginPath();
      ctx.arc(s / 2, y + h * 0.71, w * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8c8c8';
      ctx.beginPath();
      ctx.arc(s / 2, y + h * 0.71, w * 0.1, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'heart',
    label: 'Dithered heart',
    draw: (ctx, s) => {
      const g = ctx.createLinearGradient(0, s * 0.15, s, s * 0.85);
      g.addColorStop(0, '#b8b8b8');
      g.addColorStop(0.5, '#585858');
      g.addColorStop(1, '#1a1a1a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.82);
      ctx.bezierCurveTo(s * 0.12, s * 0.56, s * 0.12, s * 0.24, s * 0.34, s * 0.22);
      ctx.bezierCurveTo(s * 0.44, s * 0.21, s * 0.5, s * 0.3, s * 0.5, s * 0.34);
      ctx.bezierCurveTo(s * 0.5, s * 0.3, s * 0.56, s * 0.21, s * 0.66, s * 0.22);
      ctx.bezierCurveTo(s * 0.88, s * 0.24, s * 0.88, s * 0.56, s * 0.5, s * 0.82);
      ctx.fill();
    },
  },
  {
    id: 'bow',
    label: 'Ribbon bow',
    draw: (ctx, s) => {
      ctx.fillStyle = '#5a5a5a';
      ctx.strokeStyle = '#1f1f1f';
      ctx.lineWidth = s * 0.03;
      const drawLoop = (dir: number) => {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, s * 0.44);
        ctx.bezierCurveTo(
          s * (0.5 + dir * 0.36),
          s * 0.18,
          s * (0.5 + dir * 0.38),
          s * 0.58,
          s * 0.5,
          s * 0.48
        );
        ctx.fill();
        ctx.stroke();
      };
      drawLoop(-1);
      drawLoop(1);
      ctx.beginPath();
      ctx.moveTo(s * 0.46, s * 0.48);
      ctx.lineTo(s * 0.32, s * 0.82);
      ctx.lineTo(s * 0.4, s * 0.77);
      ctx.lineTo(s * 0.5, s * 0.52);
      ctx.lineTo(s * 0.6, s * 0.77);
      ctx.lineTo(s * 0.68, s * 0.82);
      ctx.lineTo(s * 0.54, s * 0.48);
      ctx.fill();
      shadedCircle(ctx, s * 0.5, s * 0.46, s * 0.075);
    },
  },
  {
    id: 'wing',
    label: 'Angel wing',
    draw: (ctx, s) => {
      const g = ctx.createLinearGradient(s * 0.15, s * 0.2, s * 0.85, s * 0.8);
      g.addColorStop(0, '#c8c8c8');
      g.addColorStop(1, '#303030');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = s * 0.025;
      ctx.beginPath();
      ctx.moveTo(s * 0.18, s * 0.72);
      ctx.quadraticCurveTo(s * 0.24, s * 0.22, s * 0.86, s * 0.22);
      ctx.quadraticCurveTo(s * 0.72, s * 0.44, s * 0.62, s * 0.5);
      ctx.quadraticCurveTo(s * 0.74, s * 0.58, s * 0.46, s * 0.66);
      ctx.quadraticCurveTo(s * 0.56, s * 0.75, s * 0.18, s * 0.72);
      ctx.fill();
      ctx.stroke();
    },
  },
  {
    id: 'shell',
    label: 'Seashell',
    draw: (ctx, s) => {
      shadedCircle(ctx, s * 0.5, s * 0.48, s * 0.3);
      ctx.fillStyle = '#4a4a4a';
      ctx.fillRect(s * 0.36, s * 0.74, s * 0.28, s * 0.1);
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = s * 0.025;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, s * 0.76);
        ctx.lineTo(s * (0.5 + i * 0.12), s * 0.22);
        ctx.stroke();
      }
    },
  },
  {
    id: 'sparkle',
    label: 'Four-point star',
    draw: (ctx, s) => {
      const c = s / 2;
      const r1 = s * 0.38;
      const r2 = s * 0.11;
      const g = ctx.createRadialGradient(c, c, r2 * 0.2, c, c, r1);
      g.addColorStop(0, '#c0c0c0');
      g.addColorStop(1, '#202020');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? r1 : r2;
        const px = c + Math.cos(ang) * r;
        const py = c + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    id: 'disco',
    label: 'Disco orb',
    draw: (ctx, s) => {
      shadedCircle(ctx, s * 0.5, s * 0.5, s * 0.34);
      ctx.strokeStyle = '#dcdcdc';
      ctx.lineWidth = s * 0.018;
      for (let i = 1; i < 5; i++) {
        const y = s * (0.2 + i * 0.12);
        ctx.beginPath();
        ctx.moveTo(s * 0.18, y);
        ctx.lineTo(s * 0.82, y);
        ctx.stroke();
      }
      for (let i = 1; i < 5; i++) {
        const x = s * (0.2 + i * 0.12);
        ctx.beginPath();
        ctx.moveTo(x, s * 0.18);
        ctx.lineTo(x, s * 0.82);
        ctx.stroke();
      }
    },
  },
  {
    id: 'ticket',
    label: 'Receipt stub',
    draw: (ctx, s) => {
      ctx.save();
      ctx.translate(s / 2, s / 2);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#707070';
      ctx.fillRect(-s * 0.32, -s * 0.15, s * 0.64, s * 0.3);
      ctx.strokeStyle = '#181818';
      ctx.lineWidth = s * 0.03;
      ctx.strokeRect(-s * 0.32, -s * 0.15, s * 0.64, s * 0.3);
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(-s * 0.2, -s * 0.05, s * 0.4, s * 0.1);
      ctx.restore();
    },
  },
  {
    id: 'matcha',
    label: 'Iced drink',
    draw: (ctx, s) => {
      ctx.fillStyle = '#686868';
      ctx.beginPath();
      ctx.moveTo(s * 0.3, s * 0.34);
      ctx.lineTo(s * 0.7, s * 0.34);
      ctx.lineTo(s * 0.63, s * 0.84);
      ctx.lineTo(s * 0.37, s * 0.84);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(s * 0.35, s * 0.4, s * 0.3, s * 0.14);
      ctx.strokeStyle = '#222';
      ctx.lineWidth = s * 0.045;
      ctx.beginPath();
      ctx.moveTo(s * 0.56, s * 0.14);
      ctx.lineTo(s * 0.48, s * 0.62);
      ctx.stroke();
    },
  },
  {
    id: 'headphones',
    label: 'Headphones',
    draw: (ctx, s) => {
      ctx.strokeStyle = '#2a2a2a';
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.52, s * 0.28, Math.PI, 0);
      ctx.stroke();
      shadedCircle(ctx, s * 0.24, s * 0.62, s * 0.12);
      shadedCircle(ctx, s * 0.76, s * 0.62, s * 0.12);
    },
  },
  {
    id: 'camera',
    label: 'Digital cam',
    draw: (ctx, s) => {
      ctx.fillStyle = '#666';
      ctx.beginPath();
      ctx.roundRect(s * 0.16, s * 0.3, s * 0.68, s * 0.46, s * 0.08);
      ctx.fill();
      ctx.fillStyle = '#b8b8b8';
      ctx.fillRect(s * 0.24, s * 0.36, s * 0.14, s * 0.08);
      shadedCircle(ctx, s * 0.56, s * 0.53, s * 0.15);
    },
  },
  {
    id: 'flower',
    label: 'Daisy',
    draw: (ctx, s) => {
      const c = s / 2;
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        shadedCircle(
          ctx,
          c + Math.cos(ang) * s * 0.2,
          c + Math.sin(ang) * s * 0.2,
          s * 0.14
        );
      }
      ctx.fillStyle = '#d0d0d0';
      ctx.beginPath();
      ctx.arc(c, c, s * 0.11, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'moon',
    label: 'Crescent moon',
    draw: (ctx, s) => {
      shadedCircle(ctx, s * 0.48, s * 0.5, s * 0.3);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(s * 0.62, s * 0.44, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'cherry',
    label: 'Cherries',
    draw: (ctx, s) => {
      ctx.strokeStyle = '#262626';
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.moveTo(s * 0.34, s * 0.64);
      ctx.quadraticCurveTo(s * 0.46, s * 0.24, s * 0.56, s * 0.22);
      ctx.quadraticCurveTo(s * 0.62, s * 0.38, s * 0.68, s * 0.64);
      ctx.stroke();
      shadedCircle(ctx, s * 0.34, s * 0.68, s * 0.14);
      shadedCircle(ctx, s * 0.66, s * 0.68, s * 0.14);
    },
  },
  {
    id: 'passport',
    label: 'Stamp',
    draw: (ctx, s) => {
      ctx.strokeStyle = '#222';
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.5, s * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = s * 0.025;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.5, s * 0.23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.font = `bold ${Math.round(s * 0.18)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2026', s * 0.5, s * 0.5);
    },
  },
  {
    id: 'envelope',
    label: 'Love note',
    draw: (ctx, s) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(s * 0.16, s * 0.28, s * 0.68, s * 0.44);
      ctx.strokeStyle = '#1d1d1d';
      ctx.lineWidth = s * 0.035;
      ctx.strokeRect(s * 0.16, s * 0.28, s * 0.68, s * 0.44);
      ctx.beginPath();
      ctx.moveTo(s * 0.16, s * 0.28);
      ctx.lineTo(s * 0.5, s * 0.55);
      ctx.lineTo(s * 0.84, s * 0.28);
      ctx.stroke();
    },
  },
  {
    id: 'cloud',
    label: 'Cloud',
    draw: (ctx, s) => {
      shadedCircle(ctx, s * 0.34, s * 0.56, s * 0.17);
      shadedCircle(ctx, s * 0.5, s * 0.44, s * 0.22);
      shadedCircle(ctx, s * 0.68, s * 0.56, s * 0.16);
      ctx.fillStyle = '#555';
      ctx.fillRect(s * 0.32, s * 0.54, s * 0.38, s * 0.19);
    },
  },
];

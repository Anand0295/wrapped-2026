import { hexToRgb, renderDitheredPhoto, renderDitheredSticker, STICKERS } from './stickers';
import type { AppState, PlacedSticker } from './types';

let cachedPaperUrl: string | null = null;

/** Generates a subtle crumpled thermal-paper data URL once per session. */
export function getPaperTextureUrl(): string {
  if (cachedPaperUrl) return cachedPaperUrl;
  const w = 360;
  const h = 520;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#faf9f6';
  ctx.fillRect(0, 0, w, h);

  // Soft diagonal paper crease gradients
  for (let i = 0; i < 18; i++) {
    const x1 = ((i * 73) % w);
    const y1 = ((i * 137) % h);
    const x2 = x1 + ((i % 2 === 0 ? 1 : -1) * (90 + (i * 17) % 120));
    const y2 = y1 + (70 + (i * 29) % 110);
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, 'rgba(180,185,195,0.09)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (((i * 1103515245 + 12345) >>> 16) & 15) - 7;
    d[i] = Math.min(255, Math.max(225, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(225, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(222, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  cachedPaperUrl = c.toDataURL('image/png');
  return cachedPaperUrl;
}

export function generateBarcodeBars(seedText: string): number[] {
  const bars: number[] = [];
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = 0; i < 44; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    bars.push(1 + (Math.abs(h) % 4));
  }
  return bars;
}

export function formatReceiptRows(state: AppState): Array<{ label: string; value: string; bold?: boolean }> {
  const a = state.answers;
  const clean = (v: string, fallback = '—') => (v.trim() ? v.trim().toUpperCase() : fallback);
  return [
    { label: 'TOP SONG', value: clean(a.topSong) },
    { label: 'TOP FOOD', value: clean(a.topFood) },
    { label: 'TOP DRINK', value: clean(a.topDrink) },
    { label: 'FAV MEMORY', value: clean(a.favMemory) },
    { label: 'BIGGEST WIN', value: clean(a.biggestWin) },
    { label: 'BIGGEST L', value: clean(a.biggestL) },
    { label: '2026 WAS', value: clean(a.yearDesc) },
  ];
}

export function renderBarcodeSvg(seed: string): string {
  const bars = generateBarcodeBars(seed);
  let x = 0;
  const rects: string[] = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push(`<rect x="${x}" y="0" width="${w * 1.9}" height="46" fill="currentColor" />`);
    }
    x += w * 1.9 + 1.4;
  });
  return `<svg viewBox="0 0 ${Math.ceil(x)} 46" preserveAspectRatio="none" class="barcode-svg">${rects.join('')}</svg>`;
}

/** Exports a high-DPI PNG of the finished receipt including photo & stickers. */
export async function exportReceiptPng(
  state: AppState,
  photoImg: HTMLImageElement | null
): Promise<void> {
  const scale = 2;
  const w = 420;
  const rows = formatReceiptRows(state);
  const photoH = photoImg ? 185 : 0;
  const h = 660 + photoH;

  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Soft sky backdrop
  ctx.fillStyle = '#dcebfb';
  ctx.fillRect(0, 0, w, h);

  const rx = 30;
  const ry = 22;
  const rw = w - 60;
  const rh = h - 44;

  // Serrated receipt path
  ctx.save();
  ctx.shadowColor = 'rgba(18, 28, 45, 0.16)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#faf9f6';
  ctx.beginPath();
  const teeth = 26;
  const tw = rw / teeth;
  ctx.moveTo(rx, ry + 6);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(rx + i * tw + tw * 0.5, ry);
    ctx.lineTo(rx + (i + 1) * tw, ry + 6);
  }
  ctx.lineTo(rx + rw, ry + rh - 6);
  for (let i = teeth - 1; i >= 0; i--) {
    ctx.lineTo(rx + i * tw + tw * 0.5, ry + rh);
    ctx.lineTo(rx + i * tw, ry + rh - 6);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Clip inside receipt for content & stickers
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry + 6, rw, rh - 12);
  ctx.clip();

  // Paper creases
  const paperImg = new Image();
  paperImg.src = getPaperTextureUrl();
  await new Promise<void>((res) => {
    if (paperImg.complete) res();
    else paperImg.onload = () => res();
  });
  ctx.globalAlpha = 0.7;
  ctx.drawImage(paperImg, rx, ry, rw, rh);
  ctx.globalAlpha = 1;

  const [ir, ig, ib] = hexToRgb(state.ink);
  const inkCss = `rgb(${ir}, ${ig}, ${ib})`;
  ctx.fillStyle = inkCss;
  ctx.strokeStyle = inkCss;

  let cy = ry + 36;
  ctx.textAlign = 'center';
  ctx.font = '600 11px "Sometype Mono", monospace';
  ctx.fillText('*** YEAR IN REVIEW ***', w / 2, cy);

  cy += 34;
  ctx.font = '700 32px "Sometype Mono", monospace';
  ctx.fillText('2026', w / 2, cy);
  cy += 32;
  ctx.fillText('WRAPPED', w / 2, cy);

  cy += 24;
  ctx.font = '600 11px "Sometype Mono", monospace';
  ctx.fillText('JAN 01 - DEC 31 2026', w / 2, cy);

  cy += 18;
  const custName = (state.answers.name || 'GUEST').trim().toUpperCase();
  const custHandle = (state.answers.handle || '@2026').trim().toUpperCase();
  ctx.fillText(`CUSTOMER: ${custName} · ${custHandle}`, w / 2, cy);

  if (photoImg) {
    cy += 16;
    const dithered = renderDitheredPhoto(photoImg, state.ink, 240);
    const pw = 210;
    const ph = Math.round((dithered.height / dithered.width) * pw);
    ctx.drawImage(dithered, (w - pw) / 2, cy, pw, Math.min(155, ph));
    cy += Math.min(155, ph) + 12;
  }

  const drawDashed = (y: number) => {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(rx + 22, y);
    ctx.lineTo(rx + rw - 22, y);
    ctx.stroke();
    ctx.restore();
  };

  cy += 16;
  drawDashed(cy);
  cy += 20;
  ctx.font = '600 11px "Sometype Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ITEM', rx + 22, cy);
  ctx.textAlign = 'right';
  ctx.fillText('VALUE', rx + rw - 22, cy);
  cy += 10;
  drawDashed(cy);

  cy += 24;
  ctx.font = '600 12px "Sometype Mono", monospace';
  for (const r of rows) {
    ctx.textAlign = 'left';
    ctx.fillText(r.label, rx + 22, cy);
    ctx.textAlign = 'right';
    ctx.fillText(r.value.slice(0, 22), rx + rw - 22, cy);
    cy += 24;
  }

  cy += 4;
  drawDashed(cy);
  cy += 22;
  ctx.textAlign = 'left';
  ctx.fillText('SUBTOTAL', rx + 22, cy);
  ctx.textAlign = 'right';
  ctx.fillText('365 DAYS', rx + rw - 22, cy);
  cy += 22;
  ctx.textAlign = 'left';
  ctx.fillText('TAX', rx + 22, cy);
  ctx.textAlign = 'right';
  ctx.fillText('29.2 DAYS', rx + rw - 22, cy);

  cy += 28;
  ctx.font = '700 16px "Sometype Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('RATING', rx + 22, cy);
  ctx.textAlign = 'right';
  ctx.fillText((state.answers.rating || '10/10').trim().toUpperCase().slice(0, 16), rx + rw - 22, cy);

  cy += 16;
  drawDashed(cy);
  cy += 22;
  ctx.font = '600 12px "Sometype Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NEXT YEAR', rx + 22, cy);
  ctx.textAlign = 'right';
  ctx.fillText((state.answers.nextYear || 'MORE JOY').trim().toUpperCase().slice(0, 22), rx + rw - 22, cy);

  cy += 16;
  drawDashed(cy);
  cy += 28;
  ctx.textAlign = 'center';
  ctx.font = '700 12px "Sometype Mono", monospace';
  ctx.fillText('THANK YOU, SEE YOU IN 2027', w / 2, cy);

  // Barcode
  cy += 16;
  const bars = generateBarcodeBars(custName + custHandle + state.answers.topSong);
  const bxStart = rx + 28;
  const bwAvail = rw - 56;
  const totalUnits = bars.reduce((acc, b) => acc + b + 0.8, 0);
  const unitW = bwAvail / totalUnits;
  let bx = bxStart;
  bars.forEach((b, idx) => {
    const seg = b * unitW;
    if (idx % 2 === 0) {
      ctx.fillRect(bx, cy, Math.max(1, seg), 44);
    }
    bx += seg + 0.8 * unitW;
  });

  cy += 64;
  ctx.font = '600 10px "Sometype Mono", monospace';
  ctx.globalAlpha = 0.85;
  ctx.fillText('INSPIRED BY @CATHERINEE.MD', w / 2, cy);
  ctx.globalAlpha = 1;

  // Placed stickers
  for (const st of state.stickers) {
    drawStickerOnExport(ctx, st, state.ink, rx, ry, rw, rh);
  }

  ctx.restore();

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = 'yearly-receipt-2026.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function drawStickerOnExport(
  ctx: CanvasRenderingContext2D,
  placed: PlacedSticker,
  ink: string,
  rx: number,
  ry: number,
  rw: number,
  rh: number
) {
  const def = STICKERS.find((s) => s.id === placed.stickerId);
  if (!def) return;
  const sc = renderDitheredSticker(def, ink, 128);
  const cx = rx + (placed.x / 100) * rw;
  const cy = ry + (placed.y / 100) * rh;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((placed.rotation * Math.PI) / 180);
  ctx.drawImage(sc, -placed.size / 2, -placed.size / 2, placed.size, placed.size);
  ctx.restore();
}

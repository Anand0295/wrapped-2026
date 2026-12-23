// Animated pixel-dithered sky-blue and white cloud background

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  let v = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

export function startSkyShader(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let rafId = 0;
  let active = true;
  const cell = 10; // pixel block size for crisp retro dithered clouds

  const offscreen = document.createElement('canvas');
  const octx = offscreen.getContext('2d');

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    offscreen.width = Math.max(32, Math.ceil(canvas.width / cell));
    offscreen.height = Math.max(24, Math.ceil(canvas.height / cell));
  };

  resize();
  window.addEventListener('resize', resize);

  let lastFrame = 0;
  const render = (now: number) => {
    if (!active) return;
    rafId = requestAnimationFrame(render);
    if (now - lastFrame < 66) return; // ~15 fps for calm retro drift
    lastFrame = now;

    if (!octx) return;
    const w = offscreen.width;
    const h = offscreen.height;
    const img = octx.createImageData(w, h);
    const data = img.data;
    const t = now * 0.00018;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x / w) * 3.4 + t;
        const ny = (y / h) * 2.4 + t * 0.35;
        const n = fbm(nx, ny);

        // Soft vertical sky gradient + cloud density
        const grad = 0.16 * (1 - y / h);
        const density = Math.min(1, Math.max(0, (n + grad - 0.32) * 1.9));
        const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;

        // Quantize into 3 crisp sky tones (deep sky, soft sky, cloud white)
        let r = 166;
        let g = 205;
        let b = 247;
        if (density > threshold + 0.22) {
          r = 252;
          g = 253;
          b = 255;
        } else if (density > threshold - 0.16) {
          r = 206;
          g = 228;
          b = 252;
        }

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
  };

  rafId = requestAnimationFrame(render);

  return () => {
    active = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}

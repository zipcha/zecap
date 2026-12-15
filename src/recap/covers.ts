// 플롯 표지. 제타 이미지 서버에서 받고, 없거나 못 받으면 플롯 ID로 정해지는 도트 풍경을 대신 쓴다.
import type { PlotRef } from '../shared/types';

export type Cover = HTMLImageElement | HTMLCanvasElement;
export type CoverOf = (plot: PlotRef) => Cover;

/** 표지를 찾아 주는 함수를 만든다. 처음에는 풍경을 주고, 표지가 도착할 때마다 onArrive를 부른다 */
export function coverLoader(onArrive: () => void): CoverOf {
  const scenes = new Map<string, HTMLCanvasElement>();
  const images = new Map<string, HTMLImageElement>();

  return (plot) => {
    if (plot.imageUrl) {
      let image = images.get(plot.imageUrl);
      if (!image) {
        image = new Image();
        // 이렇게 받아야 캔버스에 그린 뒤에도 PNG로 저장할 수 있다
        image.crossOrigin = 'anonymous';
        image.referrerPolicy = 'no-referrer';
        image.onload = onArrive;
        image.src = plot.imageUrl;
        images.set(plot.imageUrl, image);
      }
      if (image.complete && image.naturalWidth > 0) return image;
    }
    let scene = scenes.get(plot.plotId);
    if (!scene) scenes.set(plot.plotId, (scene = drawScene(plot.plotId)));
    return scene;
  };
}

const W = 36;
const H = 48;

// [하늘 위, 하늘 아래, 먼 곳, 가까운 곳, 빛]
const PALETTES = [
  ['#1b1740', '#7a3b8f', '#3a2468', '#150f2e', '#ffd98a'],
  ['#0d2b45', '#5f8f9f', '#203c56', '#0a1a2b', '#ffecd6'],
  ['#3b1c32', '#e2725b', '#6a1e55', '#1f0f1c', '#ffe3a3'],
  ['#10312b', '#7fb069', '#1f5c4b', '#0a1f1b', '#f4f1bb'],
  ['#1d2b53', '#c97b9d', '#4a3f7a', '#11183a', '#fff1e8'],
  ['#2b1b0e', '#d99a4e', '#6b3f1d', '#1a0f07', '#fff0c2'],
];

/** 같은 ID는 늘 같은 풍경이 되게, 글자로 난수를 만든다 */
function randomOf(text: string): () => number {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.codePointAt(0)!, 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const mix = (a: string, b: string, t: number) => `rgb(${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)).join(',')})`;

function drawScene(id: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const random = randomOf(id);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const dot = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  random(); // 첫 값은 비슷한 ID끼리 닮아서 버린다
  const kind = int(0, 2);
  const [top, bottom, far, near, light] = PALETTES[int(0, PALETTES.length - 1)];

  const bands = 8;
  for (let i = 0; i < bands; i++) dot(0, i * 5, W, 5, mix(top, bottom, i / (bands - 1)));
  dot(0, bands * 5, W, H, bottom);
  for (let i = 0; i < 16; i++) dot(int(0, W - 1), int(0, 20), 1, 1, light);

  const r = int(3, 5);
  const [mx, my] = [int(8, W - 9), int(8, 16)];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) dot(mx + x, my + y, 1, 1, light);

  const [p1, p2] = [random() * 6, random() * 6];
  for (let x = 0; x < W; x++) dot(x, Math.round(28 + 3 * Math.sin(x / 5 + p1) + 2 * Math.sin(x / 2.3 + p2)), 1, H, far);

  if (kind === 0) {
    // 도시: 불 켜진 창문
    for (let x = 0; x < W; ) {
      const w = int(5, 8);
      const y = int(26, 37);
      dot(x, y, w, H, near);
      for (let wy = y + 2; wy < H - 1; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) if (random() < 0.4) dot(wx, wy, 1, 1, light);
      x += w + int(0, 1);
    }
  } else if (kind === 1) {
    // 숲
    dot(0, 42, W, H, near);
    for (let x = -2; x < W; x += int(4, 6)) {
      const h = int(9, 16);
      for (let y = 0; y < h; y++) dot(x + 4 - Math.floor((y % 5) / 2 + y / 5), 43 - h + y, 1 + 2 * Math.floor((y % 5) / 2 + y / 5), 1, near);
    }
  } else {
    // 바다: 물에 비친 빛
    dot(0, 34, W, H, near);
    for (let y = 35; y < H; y += 2) dot(mx - int(1, 5), y, int(3, 8), 1, mix(near, light, 0.65));
    dot(0, 34, W, 1, mix(near, bottom, 0.6));
  }
  return canvas;
}

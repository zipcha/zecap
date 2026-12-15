// 카드의 무대: 표지로 만든 배경, 전구 줄, 눈, 모닥불 빛. tick이 같으면 늘 같은 그림이다.
import type { Cover } from './covers';
import { BULBS, randomOf, SNOW, WHITE } from './palette';
import { panel as plainPanel } from './pixel';

export const WIDTH = 1080;
export const HEIGHT = 1920;

type Ctx = CanvasRenderingContext2D;

/** 네모를 꽉 채우게 표지를 그린다. 세로가 남으면 얼굴이 있을 위쪽을 남긴다 */
export function fillCover(ctx: Ctx, cover: Cover, x: number, y: number, w: number, h: number) {
  const isImage = cover instanceof HTMLImageElement;
  const [cw, ch] = isImage ? [cover.naturalWidth, cover.naturalHeight] : [cover.width, cover.height];
  const scale = Math.max(w / cw, h / ch);
  const [sw, sh] = [w / scale, h / scale];
  ctx.imageSmoothingEnabled = isImage;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cover, (cw - sw) / 2, (ch - sh) * (isImage ? 0.2 : 0.6), sw, sh, x, y, w, h);
}

const backdrops = new WeakMap<Cover, HTMLCanvasElement>();

/** 표지를 흐리게 깐 배경. 흐리게 만들기는 느려서 표지마다 한 번만 하고 다시 쓴다 */
export function backdropOf(cover: Cover): HTMLCanvasElement {
  let made = backdrops.get(cover);
  if (!made) {
    // 어차피 흐려지므로 4분의 1 크기로 만든다
    made = document.createElement('canvas');
    made.width = WIDTH / 4;
    made.height = HEIGHT / 4;
    const ctx = made.getContext('2d')!;
    ctx.filter = 'blur(15px) saturate(1.2) sepia(0.25)';
    fillCover(ctx, cover, -30, -30, WIDTH / 4 + 60, HEIGHT / 4 + 60);
    backdrops.set(cover, made);
  }
  return made;
}

/** 윗변에 눈이 쌓인 패널. 쌓인 모양은 자리마다 다르고, 같은 자리는 늘 같다 */
export function snowyPanel(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, border: string) {
  plainPanel(ctx, x, y, w, h, fill, border);
  const random = randomOf(`${Math.round(x)}/${Math.round(y)}`);
  ctx.fillStyle = SNOW;
  let left = x + 24;
  while (left < x + w - 60) {
    const right = Math.min(left + 24 + Math.floor(random() * 9) * 8, x + w - 24);
    if (random() < 0.62) {
      ctx.fillRect(left, y - 4, right - left, 8);
      if (right - left > 40) ctx.fillRect(left + 8, y - 12, right - left - 24, 8);
      if (random() < 0.5) ctx.fillRect(left + 8, y + 4, 8, 8);
    }
    left = right + 8;
  }
}

export function garland(ctx: Ctx, tick: number) {
  const step = 8;
  const span = 270;
  const sag = (x: number) => Math.round((18 + 26 * Math.sin((Math.PI * (x % span)) / span)) / step) * step;
  ctx.fillStyle = '#5c4038';
  for (let x = 0; x < WIDTH; x += step) ctx.fillRect(x, sag(x) - step, step, step);
  for (let i = 0, x = 24; x < WIDTH; i++, x += 72) {
    const lit = (i * 3 + Math.floor(tick / 6)) % 5 !== 0;
    const y = sag(x);
    const color = BULBS[i % BULBS.length];
    if (lit) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.18;
      ctx.fillRect(x - 16, y - 8, 48, 48);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = lit ? color : '#6d4a42';
    ctx.fillRect(x, y, 16, 24);
    ctx.fillStyle = lit ? WHITE : '#8a625a';
    ctx.fillRect(x, y, 8, 8);
  }
}

export function snowfall(ctx: Ctx, tick: number, seed: string, count: number) {
  const random = randomOf(seed);
  for (let i = 0; i < count; i++) {
    const size = random() < 0.3 ? 12 : 8;
    const [x0, speed, phase] = [random() * WIDTH, (size === 12 ? 9 : 5) + random() * 4, random() * HEIGHT];
    const x = Math.round((x0 + Math.sin((tick + i * 13) / 14) * 24) / 4) * 4;
    ctx.fillStyle = `rgba(255, 244, 230, ${size === 12 ? 0.75 : 0.4})`;
    ctx.fillRect(x, Math.round(((phase + tick * speed) % HEIGHT) / 4) * 4, size, size);
  }
}

/** 아래에서 올라오는 모닥불 빛과 바닥에 쌓인 눈 */
export function hearthLight(ctx: Ctx, tick: number) {
  const flicker = [0, 0.04, 0.02, 0.05][Math.floor(tick / 2) % 4];
  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT + 120, 60, WIDTH / 2, HEIGHT + 120, 1150);
  glow.addColorStop(0, `rgba(255, 150, 70, ${0.42 + flicker})`);
  glow.addColorStop(1, 'rgba(255, 138, 76, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += 12) {
    const y = HEIGHT - 36 + Math.round((10 * Math.sin(x / 120) + 6 * Math.sin(x / 47)) / 6) * 6;
    ctx.fillStyle = '#e8cdbf';
    ctx.fillRect(x, y, 12, HEIGHT);
    ctx.fillStyle = SNOW;
    ctx.fillRect(x, y, 12, 12);
  }
}

/** 칭호가 새겨질 때 터지는 도트 색종이 */
export function confetti(ctx: Ctx, t: number) {
  if (t < 0 || t > 2100) return;
  const random = randomOf('confetti');
  const s = t / 1000;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (2100 - t) / 500);
  for (let i = 0; i < 110; i++) {
    const side = i % 2 ? 1 : -1;
    const [vx, vy, size] = [(120 + random() * 620) * -side, -(900 + random() * 900), 12 + Math.floor(random() * 3) * 4];
    const x = WIDTH / 2 + side * 560 + vx * s * 1.3;
    const y = 1500 + vy * s + 1100 * s * s;
    ctx.fillStyle = BULBS[i % BULBS.length];
    // 팔랑이는 것처럼 폭을 바꾼다
    ctx.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, Math.floor(t / 90 + i) % 3 ? size : size / 2, size);
  }
  ctx.restore();
}

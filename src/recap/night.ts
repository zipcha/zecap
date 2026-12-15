// 시작 화면의 도트 풍경: 눈 내리는 밤, 오두막, 모닥불과 체크포인트 깃발. 한 칸 = 도트 하나.
import { BULBS, EMBER, mix, randomOf, SAVE, SNOW } from './palette';

type Ctx = CanvasRenderingContext2D;

export function sprite(ctx: Ctx, rows: string[], x: number, y: number, colors: Record<string, string>, size = 1) {
  rows.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (!colors[cell]) return;
      ctx.fillStyle = colors[cell];
      ctx.fillRect(x + c * size, y + r * size, size, size);
    }),
  );
}

const FLAMES = [
  ['....o....', '...oo.o..', '..ooyoo..', '.ooyyyoo.', '.oyywyyo.', '..oywyo..'],
  ['..o......', '..oo.o...', '.ooyooo..', '.oyyyyoo.', '.ooywyyo.', '..oywyo..'],
  ['.....o...', '..o.oo...', '..oooyoo.', '.ooyyyyo.', '.oyywyoo.', '..oywyo..'],
];
const LOGS = ['.bb...bb.', 'bBBbbbBBb', '.bbBBBbb.'];
const CAT = ['#..#.....', '####.....', '####...##', '########.', '.######..', '.######..'];

/** 제타 로고. 밤하늘에 달 대신 떠 있다 */
const LOGO = [
  '...........##...........',
  '.........######.........',
  '........########........',
  '......############......',
  '....##..############....',
  '..####....############..',
  '.#####.....############.',
  '######.......###########',
  '######.........#########',
  '######...........#######',
  '#######...........######',
  '#########.........######',
  '##########........######',
  '############......######',
  '.##########.......#####.',
  '...######.........###...',
  '.....##...........#.....',
  '.....#...........##.....',
  '...###.........######...',
  '.#####.......##########.',
  '######......############',
  '######........##########',
  '######.........#########',
  '######...........#######',
  '#######...........######',
  '#########.........######',
  '###########.......######',
  '#############.....######',
  '..#############...####..',
  '....############..##....',
  '......############......',
  '........########........',
  '.........######.........',
  '...........##...........',
];
const [LOGO_W, LOGO_H] = [LOGO[0].length, LOGO.length];

/** moon = 로고의 왼쪽 위 칸 */
export function drawNight(ctx: Ctx, w: number, h: number, tick: number, moon: { x: number; y: number }): void {
  const random = randomOf('checkpoint');
  const dot = (x: number, y: number, dw: number, dh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), dw, dh);
  };
  const ground = Math.round(h * 0.74);

  const bands = 12;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const color = t < 0.6 ? mix('#191230', '#4a2748', t / 0.6) : mix('#4a2748', '#c8644a', (t - 0.6) / 0.4);
    dot(0, Math.floor((ground / bands) * i), w, Math.ceil(ground / bands) + 1, color);
  }
  for (let i = 0; i < 46; i++) {
    const [x, y] = [random() * w, random() * ground * 0.6];
    // 로고 사이로 별이 비치면 모양이 흐트러진다
    const behind = x > moon.x - 3 && x < moon.x + LOGO_W + 2 && y > moon.y - 3 && y < moon.y + LOGO_H + 2;
    if (!behind && (i * 7 + Math.floor(tick / 6)) % 11) dot(x, y, 1, 1, i % 3 ? '#cbb3c4' : SNOW);
  }

  const [mx, my] = [moon.x + LOGO_W / 2, moon.y + LOGO_H / 2];
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 34);
  halo.addColorStop(0, `rgba(255, 220, 160, ${[0.42, 0.45, 0.48, 0.45][Math.floor(tick / 5) % 4]})`);
  halo.addColorStop(1, 'rgba(255, 220, 160, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 34, my - 34, 68, 68);
  sprite(ctx, LOGO, moon.x, moon.y, { '#': SNOW });

  // 먼 눈 언덕
  for (let x = 0; x < w; x++) {
    const y = ground - 13 - 5 * Math.sin(x / 13 + 1) - 3 * Math.sin(x / 5.5);
    dot(x, y, 1, h, '#8d6076');
    dot(x, y, 1, 2, '#d9b3a8');
  }

  const tree = (cx: number, base: number, size: number) => {
    for (let y = 0; y < size; y++) {
      const half = Math.floor((y % 6) * 0.7 + y * 0.28);
      dot(cx - half, base - size + y, half * 2 + 1, 1, '#24453c');
      if (y % 6 === 0 && y > 0) dot(cx - half - 1, base - size + y, half * 2 + 3, 1, SNOW);
    }
    dot(cx, base - size - 1, 1, 2, SAVE);
    dot(cx - 1, base, 3, 3, '#3a211c');
    for (let i = 0; i < size / 4; i++) {
      const y = 4 + i * 4;
      if (y < size) dot(cx + ((i * 5) % 5) - 2, base - size + y, 1, 1, BULBS[(i + Math.floor(tick / 5)) % BULBS.length]);
    }
  };
  tree(Math.round(w * 0.06), ground + 1, 30);
  tree(Math.round(w * 0.56), ground - 1, 24);
  tree(Math.round(w * 0.97), ground + 2, 34);

  // 눈밭
  for (let x = 0; x < w; x++) {
    const y = ground + 1.5 * Math.sin(x / 9);
    dot(x, y, 1, h, '#e2c9c0');
    dot(x, y, 1, 2, SNOW);
  }

  // 오두막
  const [cx, cw, ch] = [Math.round(w * 0.12), 40, 22];
  const top = ground - ch + 3;
  dot(cx + 29, top - 19, 6, 14, '#5b3530');
  dot(cx + 28, top - 21, 8, 2, SNOW);
  for (let i = 0; i < 4; i++) {
    const rise = (Math.floor(tick / 2) + i * 7) % 28;
    ctx.globalAlpha = Math.max(0, 0.5 - rise / 56);
    dot(cx + 31 + Math.sin((rise + i) / 4) * 2, top - 23 - rise, 3 + (rise >> 3), 2 + (rise >> 4), '#f0dcd2');
    ctx.globalAlpha = 1;
  }
  dot(cx, top, cw, ch, '#6f4030');
  for (let y = 3; y < ch; y += 4) dot(cx, top + y, cw, 1, '#532d24');
  for (let y = 0; y < 13; y++) dot(cx - 4 + y * 1.6, top - y, Math.round(cw + 8 - y * 3.2), 1, '#3f2226');
  for (let y = 5; y < 15; y++) dot(cx - 4 + y * 1.6, top - y - 1, Math.round(cw + 8 - y * 3.2), 1, SNOW);
  dot(cx - 5, top - 1, cw + 10, 2, SNOW);
  for (let i = 0; i < 9; i++) dot(cx - 2 + i * 5, top + 2 + (i % 2), 1, 2, BULBS[(i + Math.floor(tick / 5)) % BULBS.length]);
  const lamp = tick % 17 === 0 ? '#ffd98c' : '#ffcb66';
  for (const wx of [cx + 4, cx + 28]) {
    dot(wx - 1, top + 6, 10, 10, '#3a211c');
    dot(wx, top + 7, 8, 8, lamp);
    dot(wx + 4, top + 7, 1, 8, '#8a5232');
    dot(wx, top + 11, 8, 1, '#8a5232');
    dot(wx - 1, top + 16, 10, 1, SNOW);
  }
  dot(cx + 16, top + 8, 8, ch - 8, '#8c3b35');
  dot(cx + 19, top + 11, 2, 2, '#8fd694');
  dot(cx + 22, top + 16, 1, 1, SAVE);

  // 모닥불이 눈밭에 비친다
  const [fx, fy] = [Math.round(w * 0.74), ground + 10];
  const flicker = [0, 2, 1, 3][Math.floor(tick / 2) % 4];
  const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 34 + flicker);
  glow.addColorStop(0, 'rgba(255, 168, 76, 0.75)');
  glow.addColorStop(1, 'rgba(255, 138, 76, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(fx - 40, fy - 40, 80, 80);
  sprite(ctx, FLAMES[Math.floor(tick / 2) % FLAMES.length], fx - 4, fy - 6, { o: EMBER, y: SAVE, w: SNOW });
  sprite(ctx, LOGS, fx - 4, fy - 1, { b: '#4a281f', B: '#7a4630' });
  sprite(ctx, CAT, fx - 19, fy - 3, { '#': '#33202b' });

  // 체크포인트 깃발
  const px = Math.round(w * 0.87);
  dot(px, ground - 14, 1, 22, '#f0dcd2');
  const wave = Math.floor(tick / 4) % 2;
  dot(px - 5, ground - 14, 5, 5, EMBER);
  dot(px - 8, ground - 13 + wave, 3, 4, EMBER);
  dot(px - 2, ground + 7, 5, 2, SNOW);

  for (let i = 0; i < 60; i++) {
    const [x0, speed, phase] = [random() * w, 0.35 + random() * 0.5, random() * h];
    dot((x0 + Math.sin((tick + i * 9) / 11) * 2 + w) % w, (phase + tick * speed) % h, 1, 1, SNOW);
  }
}

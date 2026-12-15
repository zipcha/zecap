// 도트 글자와 계단 모서리 패널. 글꼴 파일 없이 칸을 하나씩 찍는다. 숫자와 영문 라벨에만 쓰고, 한글은 보통 글꼴로 쓴다.

type Ctx = CanvasRenderingContext2D;

/** 한 글자 = 7줄. #이 찍는 칸이고, 줄의 길이가 글자의 폭이다 */
const GLYPHS: Record<string, string> = {
  '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
  '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
  '2': '.###. #...# ....# ..##. .#... #.... #####',
  '3': '.###. #...# ....# ..##. ....# #...# .###.',
  '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  '5': '##### #.... ####. ....# ....# #...# .###.',
  '6': '.###. #.... #.... ####. #...# #...# .###.',
  '7': '##### ....# ...#. ..#.. ..#.. ..#.. ..#..',
  '8': '.###. #...# #...# .###. #...# #...# .###.',
  '9': '.###. #...# #...# .#### ....# ....# .###.',
  A: '.###. #...# #...# ##### #...# #...# #...#',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.',
  E: '##### #.... #.... ####. #.... #.... #####',
  G: '.###. #...# #.... #.### #...# #...# .###.',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '### .#. .#. .#. .#. .#. ###',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# ##..# ##..# #.#.# #..## #..## #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  ',': '.. .. .. .. .. .# #.',
  '.': '. . . . . . #',
  '/': '....# ....# ...#. ..#.. .#... #.... #....',
  '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
  '?': '.###. #...# ....# ..##. ..#.. ..... ..#..',
  ' ': '... ... ... ... ... ... ...',
};
export const GLYPH_ROWS = 7;

const rowsOf = (char: string) => (GLYPHS[char] ?? GLYPHS['?']).split(' ');

/** 글자들이 차지하는 칸 수 (글자 사이 한 칸 포함) */
export function pixelCells(text: string): number {
  return [...text].reduce((sum, char) => sum + rowsOf(char)[0].length + 1, 0) - (text ? 1 : 0);
}

/** 한 칸을 px 크기로 찍는다. 그린 폭을 돌려준다 */
export function pixelText(ctx: Ctx, text: string, x: number, y: number, px: number, color: string): number {
  ctx.fillStyle = color;
  // 좌표가 소수면 칸 사이에 가는 줄이 보인다
  let left = Math.round(x);
  const top = Math.round(y);
  for (const char of text) {
    const rows = rowsOf(char);
    rows.forEach((row, r) => [...row].forEach((cell, c) => cell === '#' && ctx.fillRect(left + c * px, top + r * px, px, px)));
    left += (rows[0].length + 1) * px;
  }
  return pixelCells(text) * px;
}

/** 모서리가 두 칸짜리 계단으로 깎인 네모 */
export function steppedPath(ctx: Ctx, x: number, y: number, w: number, h: number, step: number) {
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ];
  ctx.beginPath();
  corners.forEach(([cx, cy, dx, dy], i) => {
    const points: [number, number][] = [
      [cx, cy + dy * 2 * step],
      [cx + dx * step, cy + dy * 2 * step],
      [cx + dx * step, cy + dy * step],
      [cx + dx * 2 * step, cy + dy * step],
      [cx + dx * 2 * step, cy],
    ];
    // 시계 방향으로 이으려면 오른쪽 위와 왼쪽 아래는 거꾸로 돈다
    if (i % 2 === 1) points.reverse();
    for (const [px, py] of points) ctx.lineTo(px, py);
  });
  ctx.closePath();
}

export function panel(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, border: string, step = 8) {
  steppedPath(ctx, x, y, w, h, step);
  ctx.fillStyle = border;
  ctx.fill();
  steppedPath(ctx, x + step, y + step, w - step * 2, h - step * 2, step);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 체크포인트 깃발 */
export function flag(ctx: Ctx, x: number, y: number, px: number, color: string) {
  const rows = ['#.....', '####..', '######', '####..', '#.....', '#.....', '#.....'];
  ctx.fillStyle = color;
  rows.forEach((row, r) => [...row].forEach((cell, c) => cell === '#' && ctx.fillRect(x + c * px, y + r * px, px, px)));
}

/** 메뉴에서 고른 줄을 가리키는 화살표 */
export function cursor(ctx: Ctx, x: number, y: number, px: number, color: string) {
  const rows = ['#...', '##..', '###.', '####', '###.', '##..', '#...'];
  ctx.fillStyle = color;
  rows.forEach((row, r) => [...row].forEach((cell, c) => cell === '#' && ctx.fillRect(x + c * px, y + r * px, px, px)));
}

// 색은 한곳에. 눈 내리는 밤(INK)에 불빛(SAVE, EMBER)이 켜진 느낌이다.
export const INK = '#1a1018';
export const PANEL = '#2d1c27';
export const PANEL_LIT = '#4b2630';
export const EDGE = '#7a4d50';
export const HOLE = '#432b35';
export const SAVE = '#ffc857';
export const EMBER = '#ff8a4c';
export const SNOW = '#fff4e6';
export const WHITE = '#fffaf3';
export const SOFT = '#ecd6c4';
export const FAINT = '#b8988d';
export const BULBS = ['#ffc857', '#ff6f59', '#8fd694', '#ffd9a0', '#f7a1c4'];

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

export const mix = (a: string, b: string, t: number) =>
  `rgb(${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)).join(',')})`;

/** 같은 글자는 늘 같은 난수열을 준다 */
export function randomOf(text: string): () => number {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.codePointAt(0)!, 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

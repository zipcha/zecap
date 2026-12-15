import { describe, expect, it } from 'vitest';
import { blockUnit, part, revealMs } from './draw';
import { pixelCells } from './pixel';

describe('pixelCells', () => {
  it('글자 폭에 사이 칸을 더한다', () => {
    expect(pixelCells('')).toBe(0);
    expect(pixelCells('7')).toBe(5);
    expect(pixelCells('1,074')).toBe(5 + 1 + 2 + 1 + 5 + 1 + 5 + 1 + 5);
  });
});

describe('part', () => {
  it('정한 시간 동안 0에서 1로 간다', () => {
    expect([0, 500, 1000, 1500, 9999].map((t) => part(t, 500, 1000))).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('저장할 때(Infinity)는 늘 다 채워져 있다', () => {
    expect(part(Infinity, 2300, 400)).toBe(1);
  });
});

describe('revealMs', () => {
  it('태그가 많을수록 오래 걸린다', () => {
    const tags = (n: number) => revealMs({ kind: 'tags', title: '', basis: 30, items: Array.from({ length: n }, () => ({ tag: 'x', plots: 1, share: 1 })) });
    expect(tags(5)).toBeGreaterThan(tags(1));
  });
});

describe('blockUnit', () => {
  it('칸 안에 다 들어가는 가장 작은 단위를 고른다', () => {
    expect(blockUnit(0, 100)).toBe(1);
    expect(blockUnit(100, 100)).toBe(1);
    expect(blockUnit(101, 100)).toBe(2);
    expect(blockUnit(1967, 300)).toBe(10);
    expect(blockUnit(123456, 300)).toBe(500);
  });
});

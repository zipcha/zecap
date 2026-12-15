import { describe, expect, it } from 'vitest';
import { blockUnit } from './draw';
import { pixelCells } from './pixel';

describe('pixelCells', () => {
  it('글자 폭에 사이 칸을 더한다', () => {
    expect(pixelCells('')).toBe(0);
    expect(pixelCells('7')).toBe(5);
    expect(pixelCells('1,074')).toBe(5 + 1 + 2 + 1 + 5 + 1 + 5 + 1 + 5);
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

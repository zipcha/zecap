import { describe, expect, it } from 'vitest';
import { fullTitle, plotTitle, tagTitle, turnTitle } from './titles';

describe('칭호', () => {
  it('구간의 경계에서 다음 칭호로 넘어간다', () => {
    expect([1, 9, 10, 99, 100, 299, 300, 499, 500, 999, 1000].map(plotTitle)).toEqual([
      '일편단심',
      '일편단심',
      '호기심 대장',
      '호기심 대장',
      '플롯 단골',
      '플롯 단골',
      '플롯 부자',
      '플롯 부자',
      '플롯 갑부',
      '플롯 갑부',
      '플롯 재벌',
    ]);
    expect([1, 29, 30, 99, 100, 299, 300, 999, 1000].map(turnTitle)).toEqual([
      '수다 새싹',
      '수다 새싹',
      '수다 꿈나무',
      '수다 꿈나무',
      '수다쟁이',
      '수다쟁이',
      '프로 수다러',
      '프로 수다러',
      '수다 대마왕',
    ]);
    expect(tagTitle('판타지')).toBe('판타지 덕후');
  });

  it('모은 칭호를 하나로 합치고 까닭을 적는다', () => {
    expect(fullTitle(1058, 120, '판타지')).toEqual({ name: '플롯 재벌 판타지 수다쟁이', reason: '플롯 1,058개 · 가장 긴 이야기 120턴' });
  });

  it('태그가 없거나 너무 길면 둘만 합친다', () => {
    expect(fullTitle(50, 40, '로맨스판타지아카데미물').name).toBe('호기심 대장 수다 꿈나무');
    expect(fullTitle(3, 1200, null).name).toBe('일편단심 수다 대마왕');
  });
});

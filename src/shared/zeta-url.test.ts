import { describe, expect, it } from 'vitest';
import { plotUrl } from './zeta-url';

describe('plotUrl', () => {
  it('플롯 프로필 주소를 만든다', () => {
    expect(plotUrl('1234-abcd')).toBe('https://zeta-ai.io/ko/plots/1234-abcd/profile');
  });

  it('ID에 섞인 문자가 주소를 바꾸지 못한다', () => {
    expect(plotUrl('a/b?c')).toBe('https://zeta-ai.io/ko/plots/a%2Fb%3Fc/profile');
  });
});

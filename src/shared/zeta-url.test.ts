import { describe, expect, it } from 'vitest';
import { plotUrl, roomOfUrl } from './zeta-url';

describe('roomOfUrl', () => {
  it('대화방 주소에서 방 ID를 꺼낸다', () => {
    expect(roomOfUrl('https://zeta-ai.io/ko/rooms/abc')).toBe('abc');
    expect(roomOfUrl('https://zeta-ai.io/ko/rooms/abc/')).toBe('abc');
  });

  it('대화방이 아니면 null', () => {
    expect(roomOfUrl('https://zeta-ai.io/ko')).toBeNull();
    expect(roomOfUrl('https://zeta-ai.io/ko/rooms/abc/messages')).toBeNull();
    expect(roomOfUrl('https://example.com/ko/rooms/abc')).toBeNull();
    expect(roomOfUrl(undefined)).toBeNull();
  });
});

describe('plotUrl', () => {
  it('플롯 프로필 주소를 만든다', () => {
    expect(plotUrl('1234-abcd')).toBe('https://zeta-ai.io/ko/plots/1234-abcd/profile');
  });

  it('ID에 섞인 문자가 주소를 바꾸지 못한다', () => {
    expect(plotUrl('a/b?c')).toBe('https://zeta-ai.io/ko/plots/a%2Fb%3Fc/profile');
  });
});

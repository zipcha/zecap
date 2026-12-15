import { describe, expect, it } from 'vitest';
import type { Recap } from '../shared/types';
import { postText, postUrl } from './save';

const recap: Recap = {
  year: 2026,
  past: false,
  hero: null,
  titles: 2,
  cards: [
    { kind: 'top-plots', items: [{ plotId: 'a', name: '남에게 보이기 싫은 이름', imageUrl: null, turns: 900 }] },
    { kind: 'summary', plots: 1074, turns: 4514, covers: [], tags: [], title: { name: '이야기 수집가', reason: '' } },
  ],
};

describe('postText', () => {
  it('숫자와 칭호만 넣고 플롯 이름은 넣지 않는다', () => {
    expect(postText(recap)).toBe('2026년 제타에서 플롯 1,074개를 즐기고 4,514턴을 이어 왔어요.\n칭호: 이야기 수집가\n#제타결산');
    expect(decodeURIComponent(postUrl(recap))).not.toContain('남에게 보이기 싫은 이름');
  });

  it('주소에 넣어도 해시태그와 줄바꿈이 남는다', () => {
    expect(new URL(postUrl(recap)).searchParams.get('text')).toBe(postText(recap));
  });
});

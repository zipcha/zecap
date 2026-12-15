import { describe, expect, it } from 'vitest';
import { reduceList, reduceMessages, reduceTags } from './reduce';

// 손으로 쓴 가짜 응답. 키 이름과 모양만 실제와 같고, 이름과 글은 지어낸 것이다.
const listed = (id: string, plotId: string, updatedAt: string, extra: object = {}) => ({
  id,
  updatedAt,
  unreadCount: 0,
  lastMessage: { id: 'MESSAGE-1', contents: [{ type: 'TEXT', text: '원문 미리보기' }] },
  plot: { id: plotId, name: `플롯 ${plotId}`, imageUrl: 'https://image.zeta-ai.io/plot-cover-image/a.png', mode: 'STORY_CHAT' },
  ...extra,
});

describe('reduceList', () => {
  it('방마다 ID, 플롯, 마지막 대화 시각만 꺼낸다', () => {
    const text = JSON.stringify({ rooms: [listed('r1', 'p1', '2026-03-01T00:00:00.000Z')], nextCursor: null });
    expect(reduceList(text)).toEqual({
      rooms: [{ roomId: 'r1', plotId: 'p1', plotName: '플롯 p1', imageUrl: 'https://image.zeta-ai.io/plot-cover-image/a.png?w=360', lastChatAt: Date.parse('2026-03-01T00:00:00.000Z') }],
      nextCursor: null,
    });
  });

  it('19자리 nextCursor를 끝자리까지 그대로 돌려준다', () => {
    const text = '{"rooms":[],"nextCursor":1797041413531000123}';
    expect(String(JSON.parse(text).nextCursor)).not.toBe('1797041413531000123'); // parse만 하면 달라진다
    expect(reduceList(text).nextCursor).toBe('1797041413531000123');
  });

  it('nextCursor가 맨 끝 키가 아니어도 찾는다', () => {
    expect(reduceList('{"nextCursor":1797041413531000123,"rooms":[]}').nextCursor).toBe('1797041413531000123');
    expect(reduceList('{"nextCursor":"abc","rooms":[]}').nextCursor).toBe('abc');
  });

  it('메시지 글 안의 nextCursor라는 낱말에 속지 않는다', () => {
    const room = listed('r1', 'p1', '2026-03-01T00:00:00.000Z', {
      lastMessage: { id: 'm', contents: [{ type: 'TEXT', text: '"nextCursor":999 라고 말했다' }] },
    });
    expect(reduceList(JSON.stringify({ rooms: [room], nextCursor: 123 })).nextCursor).toBe('123');
    expect(reduceList(JSON.stringify({ rooms: [room], nextCursor: null })).nextCursor).toBeNull();
  });

  it('모양이 다른 방은 건너뛴다', () => {
    const rooms = [
      listed('r1', 'p1', '2026-03-01T00:00:00.000Z'),
      { id: 'r2', updatedAt: '2026-03-01T00:00:00.000Z', plot: null },
      listed('r3', 'p3', '날짜 아님'),
      'not a room',
    ];
    expect(reduceList(JSON.stringify({ rooms, nextCursor: null })).rooms.map((r) => r.roomId)).toEqual(['r1']);
  });

  it('제타 이미지 서버가 아닌 표지 주소는 버린다', () => {
    const withImage = (imageUrl: unknown) => listed('r1', 'p1', '2026-03-01T00:00:00.000Z', { plot: { id: 'p1', name: 'n', imageUrl } });
    for (const bad of ['https://example.com/a.png', 'http://image.zeta-ai.io/a.png', 'https://image.zeta-ai.io.example.com/a.png', 'a.png', null]) {
      expect(reduceList(JSON.stringify({ rooms: [withImage(bad)], nextCursor: null })).rooms[0].imageUrl).toBeNull();
    }
  });

  it('rooms가 없으면 빈 쪽', () => {
    expect(reduceList('{"message":"error"}')).toEqual({ rooms: [], nextCursor: null });
  });
});

const message = (type: 'USER' | 'BOT', messageTime: string) => ({
  id: 'MESSAGE-1',
  sender: { id: 's', type },
  contents: [{ type: 'TEXT', text: '세지 않는 글' }],
  messageTime,
  isIntro: false,
});

describe('reduceMessages', () => {
  const from = Date.parse('2026-01-01T00:00:00.000Z');
  const to = Date.parse('2027-01-01T00:00:00.000Z');

  it('그 기간에 내가 보낸 메시지만 센다', () => {
    const json = {
      messages: [
        message('USER', '2025-12-31T23:59:59.000Z'),
        message('BOT', '2026-02-01T00:00:00.000Z'),
        message('USER', '2026-02-01T00:00:01.000Z'),
        message('USER', '2026-12-31T23:59:59.000Z'),
        message('USER', '2027-01-01T00:00:00.000Z'),
      ],
      nextCursor: 'older',
      prevCursor: null,
    };
    expect(reduceMessages(json, from, to)).toEqual({ turns: 2, oldest: Date.parse('2025-12-31T23:59:59.000Z'), nextCursor: 'older' });
  });

  it('메시지 순서와 상관없이 가장 옛 시각을 찾는다', () => {
    const json = { messages: [message('BOT', '2026-05-01T00:00:00.000Z'), message('USER', '2026-04-01T00:00:00.000Z')], nextCursor: null };
    expect(reduceMessages(json, from, to).oldest).toBe(Date.parse('2026-04-01T00:00:00.000Z'));
  });

  it('메시지가 없으면 0', () => {
    expect(reduceMessages({ messages: [], nextCursor: null }, from, to)).toEqual({ turns: 0, oldest: null, nextCursor: null });
    expect(reduceMessages(null, from, to)).toEqual({ turns: 0, oldest: null, nextCursor: null });
  });

  it('꺼낸 값에 글이 섞이지 않는다', () => {
    const out = JSON.stringify(reduceMessages({ messages: [message('USER', '2026-02-01T00:00:00.000Z')], nextCursor: null }, from, to));
    expect(out).not.toContain('세지 않는 글');
  });
});

describe('reduceTags', () => {
  it('플롯의 해시태그에서 #을 떼고 돌려준다', () => {
    expect(reduceTags({ id: 'r1', plot: { id: 'p1', hashtags: ['#일상', '힐링', ' ', 3] } })).toEqual(['일상', '힐링']);
  });

  it('없으면 빈 배열', () => {
    expect(reduceTags({ plot: {} })).toEqual([]);
    expect(reduceTags(null)).toEqual([]);
  });
});

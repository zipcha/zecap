import { describe, expect, it } from 'vitest';
import type { Answer, Ask, Send } from '../shared/protocol';
import type { CountPage, ListedRoom, ListPage } from '../shared/reduce';
import type { Cache } from '../shared/types';
import { collect, CollectError, ROOM_GAP_MS, type Deps, type Progress } from './collect';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
const NOW = at(2026, 12, 15);

const listed = (n: number, lastChatAt: number): ListedRoom => ({ roomId: `r${n}`, plotId: `p${n}`, plotName: `플롯 ${n}`, imageUrl: null, lastChatAt });

/** 가짜 제타. 목록 쪽들과 방별 메시지 쪽들을 받아, 물어본 것을 기록하며 대답한다 */
function fakeZeta(lists: ListPage[], counts: Record<string, CountPage[]>, tags: Record<string, string[]> = {}) {
  const asked: Ask[] = [];
  let active = 0;
  let peak = 0;
  const reply = (ask: Ask): Answer<unknown> => {
    switch (ask.type) {
      case 'zyr:ping':
        return { ok: true, data: true };
      case 'zyr:list':
        return { ok: true, data: ask.cursor === null ? lists[0] : lists[Number(ask.cursor)] };
      case 'zyr:count': {
        const pages = counts[ask.roomId] ?? [{ turns: 0, oldest: null, nextCursor: null }];
        return { ok: true, data: ask.cursor === null ? pages[0] : pages[Number(ask.cursor)] };
      }
      case 'zyr:tags':
        return { ok: true, data: tags[ask.roomId] ?? [] };
    }
  };
  const send = (async (ask: Ask) => {
    asked.push(ask);
    active += 1;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active -= 1;
    return reply(ask);
  }) as Send;
  return { send, asked, peak: () => peak };
}

function deps(send: Send, cache: Cache = { counts: {}, tags: {} }) {
  const progress: Progress[] = [];
  const saved: Cache[] = [];
  const waits: number[] = [];
  const value: Deps = {
    send,
    year: 2026,
    now: () => NOW,
    cache,
    saveCache: async (c) => void saved.push(structuredClone(c)),
    onProgress: (p) => void progress.push(p),
    // 방 사이에 쉬는 것은 빼고, 실패해서 기다린 시간만 적는다
    sleep: async (ms) => void (ms !== ROOM_GAP_MS && waits.push(ms)),
  };
  return { value, progress, saved, waits, cache };
}

describe('collect', () => {
  it('목록을 넘기며 받고, 방마다 턴 수를 세고, 태그를 붙인다', async () => {
    const zeta = fakeZeta(
      [
        { rooms: [listed(1, at(2026, 12, 1)), listed(2, at(2026, 11, 1))], nextCursor: '1' },
        { rooms: [listed(3, at(2026, 3, 1))], nextCursor: null },
      ],
      {
        r1: [{ turns: 40, oldest: at(2026, 6, 1), nextCursor: '1' }, { turns: 10, oldest: at(2026, 2, 1), nextCursor: null }],
        r2: [{ turns: 7, oldest: at(2026, 10, 1), nextCursor: null }],
      },
      { r1: ['일상'], r2: ['판타지'] },
    );
    const d = deps(zeta.send);
    const snapshot = await collect(d.value);

    expect(snapshot.year).toBe(2026);
    expect(snapshot.collectedAt).toBe(NOW);
    expect(snapshot.rooms.map((r) => [r.roomId, r.turns])).toEqual([
      ['r1', 50],
      ['r2', 7],
      ['r3', 0],
    ]);
    expect(snapshot.plots.p1).toEqual({ plotId: 'p1', name: '플롯 1', imageUrl: null, tags: ['일상'] });
    expect(snapshot.plots.p2.tags).toEqual(['판타지']);
    // 한 번도 말을 걸지 않은 플롯은 태그를 받지 않는다
    expect(snapshot.plots.p3.tags).toBeNull();
    expect(zeta.asked.filter((a) => a.type === 'zyr:tags')).toHaveLength(2);
  });

  it('그 해보다 앞선 방이 나오면 목록을 더 넘기지 않는다', async () => {
    const zeta = fakeZeta(
      [
        { rooms: [listed(1, at(2026, 5, 1)), listed(2, at(2025, 12, 31))], nextCursor: '1' },
        { rooms: [listed(3, at(2025, 6, 1))], nextCursor: null },
      ],
      {},
    );
    const snapshot = await collect(deps(zeta.send).value);
    expect(snapshot.rooms.map((r) => r.roomId)).toEqual(['r1']);
    expect(zeta.asked.filter((a) => a.type === 'zyr:list')).toHaveLength(1);
  });

  it('고정한 옛 방이 쪽 맨 위에 있어도 목록을 계속 넘긴다', async () => {
    const zeta = fakeZeta(
      [
        { rooms: [listed(9, at(2024, 1, 1)), listed(1, at(2026, 5, 1))], nextCursor: '1' },
        { rooms: [listed(2, at(2026, 2, 1))], nextCursor: null },
      ],
      {},
    );
    const snapshot = await collect(deps(zeta.send).value);
    expect(snapshot.rooms.map((r) => r.roomId)).toEqual(['r1', 'r2']);
  });

  it('그 해보다 앞선 메시지가 나오면 그 방은 더 넘기지 않는다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1))], nextCursor: null }], {
      r1: [{ turns: 5, oldest: at(2025, 12, 1), nextCursor: '1' }, { turns: 99, oldest: at(2025, 1, 1), nextCursor: null }],
    });
    const snapshot = await collect(deps(zeta.send).value);
    expect(snapshot.rooms[0].turns).toBe(5);
    expect(zeta.asked.filter((a) => a.type === 'zyr:count')).toHaveLength(1);
  });

  it('지난번에 센 방은 마지막 대화 시각이 같으면 다시 세지 않는다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1)), listed(2, at(2026, 4, 1))], nextCursor: null }], {
      r1: [{ turns: 3, oldest: at(2026, 5, 1), nextCursor: null }],
      r2: [{ turns: 8, oldest: at(2026, 4, 1), nextCursor: null }],
    });
    const cache: Cache = {
      counts: {
        r1: { year: 2026, lastChatAt: at(2026, 5, 1), turns: 30 }, // 그대로 → 다시 안 센다
        r2: { year: 2026, lastChatAt: at(2026, 3, 1), turns: 1 }, // 그 뒤에 더 대화함 → 다시 센다
        old: { year: 2025, lastChatAt: at(2025, 3, 1), turns: 5 }, // 다른 해 → 버린다
      },
      tags: { p1: ['저장된 태그'] },
    };
    const d = deps(zeta.send, cache);
    const snapshot = await collect(d.value);

    expect(snapshot.rooms.map((r) => r.turns)).toEqual([30, 8]);
    expect(zeta.asked.filter((a) => a.type === 'zyr:count').map((a) => (a as { roomId: string }).roomId)).toEqual(['r2']);
    expect(snapshot.plots.p1.tags).toEqual(['저장된 태그']);
    expect(d.saved.at(-1)!.counts).toEqual({
      r1: { year: 2026, lastChatAt: at(2026, 5, 1), turns: 30 },
      r2: { year: 2026, lastChatAt: at(2026, 4, 1), turns: 8 },
    });
  });

  it('한꺼번에 6개까지만 묻는다', async () => {
    const rooms = Array.from({ length: 12 }, (_, i) => listed(i + 1, at(2026, 5, 1)));
    const zeta = fakeZeta([{ rooms, nextCursor: null }], {});
    await collect(deps(zeta.send).value);
    expect(zeta.peak()).toBe(6);
  });

  it('진행 상황을 단계별로 알린다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1)), listed(2, at(2026, 4, 1))], nextCursor: null }], {
      r1: [{ turns: 3, oldest: null, nextCursor: null }],
    });
    const d = deps(zeta.send);
    await collect(d.value);
    expect(d.progress).toContainEqual({ step: 'list', rooms: 2 });
    expect(d.progress).toContainEqual({ step: 'count', done: 2, total: 2 });
    expect(d.progress.at(-1)).toEqual({ step: 'tags', done: 1, total: 1 });
  });

  it('잠깐의 실패는 기다렸다 다시 묻는다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1))], nextCursor: null }], { r1: [{ turns: 4, oldest: null, nextCursor: null }] });
    let failures = 2;
    const flaky = (async (ask: Ask) => {
      if (ask.type === 'zyr:count' && failures-- > 0) return { ok: false, reason: 'http', status: 429 };
      return zeta.send(ask);
    }) as Send;
    const d = deps(flaky);
    const snapshot = await collect(d.value);
    expect(snapshot.rooms[0].turns).toBe(4);
    expect(d.waits).toEqual([1000, 3000]);
  });

  it('계속 거절당하면 포기하고, 그때까지 센 것은 저장한다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1)), listed(2, at(2026, 4, 1))], nextCursor: null }], {
      r1: [{ turns: 4, oldest: null, nextCursor: null }],
    });
    const broken = (async (ask: Ask) => {
      if (ask.type === 'zyr:count' && ask.roomId === 'r2') return { ok: false, reason: 'http', status: 500 };
      return zeta.send(ask);
    }) as Send;
    const d = deps(broken);
    await expect(collect(d.value)).rejects.toMatchObject({ reason: 'refused' });
    expect(d.saved.at(-1)!.counts.r1.turns).toBe(4);
  });

  it('제타가 내주지 않는 방(404)은 건너뛰고 나머지를 끝까지 센다', async () => {
    const zeta = fakeZeta([{ rooms: [listed(1, at(2026, 5, 1)), listed(2, at(2026, 4, 1)), listed(3, at(2026, 3, 1))], nextCursor: null }], {
      r1: [{ turns: 4, oldest: null, nextCursor: null }],
      r3: [{ turns: 9, oldest: null, nextCursor: null }],
    });
    const missing = (async (ask: Ask) => {
      if ((ask.type === 'zyr:count' || ask.type === 'zyr:tags') && ask.roomId === 'r2') return { ok: false, reason: 'http', status: 404 };
      return zeta.send(ask);
    }) as Send;
    const d = deps(missing);
    const snapshot = await collect(d.value);

    expect(snapshot.rooms.map((r) => r.turns)).toEqual([4, 0, 9]);
    expect(snapshot.skipped).toBe(1);
    expect(d.waits).toEqual([]); // 다시 물어도 같으므로 기다리지 않는다
    expect(d.progress).toContainEqual({ step: 'count', done: 3, total: 3 });

    // 다음에 모을 때는 못 센 방만 다시 묻는다
    const before = zeta.asked.filter((a) => a.type === 'zyr:count').length;
    const again = await collect(deps(zeta.send, d.cache).value);
    expect(zeta.asked.filter((a) => a.type === 'zyr:count').slice(before)).toMatchObject([{ roomId: 'r2' }]);
    expect(again.skipped).toBe(0);
  });

  it('403은 방이 없는 것이 아니라 막힌 것이므로, 건너뛰지 않고 멈춘다', async () => {
    const rooms = Array.from({ length: 6 }, (_, i) => listed(i + 1, at(2026, 5, 1)));
    const zeta = fakeZeta([{ rooms, nextCursor: null }], { r1: [{ turns: 4, oldest: null, nextCursor: null }] });
    const blocked = (async (ask: Ask) => {
      if (ask.type === 'zyr:count' && ask.roomId !== 'r1') return { ok: false, reason: 'http', status: 403 };
      return zeta.send(ask);
    }) as Send;
    const d = deps(blocked);
    await expect(collect(d.value)).rejects.toMatchObject({ reason: 'refused' });
    // 센 것만 남고, 막힌 방은 "세지 못한 방"으로도 저장되지 않는다
    expect(Object.keys(d.saved.at(-1)!.counts)).toEqual(['r1']);
  });

  it('목록 자체를 못 받으면 건너뛰지 않고 알린다', async () => {
    const send = (async () => ({ ok: false, reason: 'http', status: 404 })) as Send;
    await expect(collect(deps(send).value)).rejects.toMatchObject({ reason: 'refused' });
  });

  it('로그인이 풀리면 다시 묻지 않고 바로 알린다', async () => {
    const send = (async () => ({ ok: false, reason: 'auth', status: 401 })) as Send;
    const d = deps(send);
    await expect(collect(d.value)).rejects.toBeInstanceOf(CollectError);
    await expect(collect(d.value)).rejects.toMatchObject({ reason: 'auth' });
    expect(d.waits).toEqual([]);
  });

  it('제타 탭에 닿지 못하면 unreachable', async () => {
    const send = (async () => {
      throw new Error('Could not establish connection');
    }) as Send;
    await expect(collect(deps(send).value)).rejects.toMatchObject({ reason: 'unreachable' });
  });
});

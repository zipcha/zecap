import { describe, expect, it } from 'vitest';
import { buildRecap, plotTotals, plotsOf, recapYear, tagShare, titleOf, turnsPerDay, UNKNOWN_PLOT } from './recap';
import type { RoomStat, Snapshot } from './types';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

const room = (roomId: string, plotId: string, turns: number): RoomStat => ({ roomId, plotId, turns, lastChatAt: at(2026, 6, 1) });

const snapshot = (rooms: RoomStat[], tags: Record<string, string[]> = {}): Snapshot => ({
  year: 2026,
  collectedAt: at(2026, 12, 15),
  skipped: 0,
  rooms,
  plots: Object.fromEntries(
    ['a', 'b', 'c', 'd'].map((id) => [id, { plotId: id, name: `플롯 ${id.toUpperCase()}`, imageUrl: `https://image.zeta-ai.io/${id}`, tags: tags[id] ?? null }]),
  ),
});

describe('recapYear', () => {
  it('2월부터 12월까지는 그 해', () => {
    expect(recapYear(new Date(2026, 11, 15))).toBe(2026);
    expect(recapYear(new Date(2026, 1, 1))).toBe(2026);
  });

  it('1월에는 막 끝난 해', () => {
    expect(recapYear(new Date(2027, 0, 3))).toBe(2026);
  });
});

describe('plotTotals', () => {
  it('같은 플롯의 방들을 더해 많은 순으로', () => {
    const snap = snapshot([room('r1', 'a', 50), room('r2', 'b', 30), room('r3', 'b', 30), room('r4', 'c', 10)]);
    expect(plotTotals(snap).map((p) => [p.plotId, p.turns])).toEqual([
      ['b', 60],
      ['a', 50],
      ['c', 10],
    ]);
  });

  it('한 번도 말을 걸지 않은 플롯은 뺀다', () => {
    const snap = snapshot([room('r1', 'a', 0), room('r2', 'b', 3)]);
    expect(plotTotals(snap).map((p) => p.plotId)).toEqual(['b']);
  });

  it('동점이면 이름순', () => {
    const snap = snapshot([room('r1', 'c', 20), room('r2', 'a', 20)]);
    expect(plotTotals(snap).map((p) => p.plotId)).toEqual(['a', 'c']);
  });

  it('이름을 모르는 플롯도 빠뜨리지 않는다', () => {
    const snap = snapshot([room('r1', 'zzz', 10)]);
    expect(plotTotals(snap)[0]).toMatchObject({ plotId: 'zzz', name: UNKNOWN_PLOT, turns: 10 });
  });

  it('그 플롯에서 가장 많이 대화한 방을 알려 준다', () => {
    const snap = snapshot([room('r1', 'a', 5), room('r2', 'a', 40), room('r3', 'a', 7)]);
    expect(plotTotals(snap)[0].roomId).toBe('r2');
  });
});

describe('turnsPerDay', () => {
  it('해가 안 끝났으면 모은 날까지로 나눈다', () => {
    expect(turnsPerDay(100, 2026, at(2026, 1, 11))).toBe(10);
  });

  it('해가 끝난 뒤에 모으면 한 해 전체로 나눈다', () => {
    expect(turnsPerDay(730, 2026, at(2027, 1, 5))).toBe(2);
  });

  it('첫날에 모아도 0으로 나누지 않는다', () => {
    expect(turnsPerDay(7, 2026, at(2026, 1, 1))).toBe(7);
  });
});

describe('tagShare', () => {
  const rooms = [room('r1', 'a', 40), room('r2', 'b', 30), room('r3', 'c', 20), room('r4', 'd', 10)];

  it('태그가 붙은 플롯 수를 세고 비율을 낸다', () => {
    const snap = snapshot(rooms, { a: ['로맨스', '학교'], b: ['#로맨스'], c: ['판타지'], d: [] });
    expect(tagShare(snap)).toEqual({
      basis: 4,
      items: [
        { tag: '로맨스', plots: 2, share: 0.5 },
        { tag: '판타지', plots: 1, share: 0.25 },
        { tag: '학교', plots: 1, share: 0.25 },
      ],
    });
  });

  it('태그를 받아 오지 않은 플롯은 분모에서 뺀다', () => {
    const snap = snapshot(rooms, { a: ['로맨스'], b: ['로맨스', '학교'] });
    expect(tagShare(snap)).toEqual({
      basis: 2,
      items: [
        { tag: '로맨스', plots: 2, share: 1 },
        { tag: '학교', plots: 1, share: 0.5 },
      ],
    });
  });

  it('한 플롯에 같은 태그가 두 번 있어도 한 번만 센다', () => {
    const snap = snapshot(rooms, { a: ['로맨스', '#로맨스', ' '] });
    expect(tagShare(snap).items).toEqual([{ tag: '로맨스', plots: 1, share: 1 }]);
  });

  it('많은 순으로 5개까지만', () => {
    const snap = snapshot(rooms, { a: ['1', '2', '3', '4', '5', '6', '7'] });
    expect(tagShare(snap).items).toHaveLength(5);
  });
});

describe('buildRecap', () => {
  it('카드 4장과 마지막 장을 만든다', () => {
    const snap = snapshot([room('r1', 'a', 50), room('r2', 'b', 30), room('r3', 'c', 0)], { a: ['로맨스'] });
    const recap = buildRecap(snap);
    expect(recap.year).toBe(2026);
    expect(recap.cards.map((card) => card.kind)).toEqual(['plot-count', 'top-plots', 'total-turns', 'tags', 'summary', 'next-year']);
    expect(recap.cards[0]).toMatchObject({ kind: 'plot-count', plots: 2, covers: [{ plotId: 'a' }, { plotId: 'b' }] });
    expect(recap.hero?.plotId).toBe('a');
    expect(recap.cards[2]).toMatchObject({ kind: 'total-turns', turns: 80 });
    expect(recap.cards[3]).toMatchObject({ kind: 'tags', basis: 1 });
    expect(recap.cards[4]).toMatchObject({ kind: 'summary', plots: 2, turns: 80, tags: ['로맨스'], covers: [{ plotId: 'a' }, { plotId: 'b' }] });
    expect(recap.cards[5]).toEqual({
      kind: 'next-year',
      items: [
        { plotId: 'a', name: '플롯 A', imageUrl: 'https://image.zeta-ai.io/a' },
        { plotId: 'b', name: '플롯 B', imageUrl: 'https://image.zeta-ai.io/b' },
      ],
    });
  });

  it('그 해가 끝난 뒤에 모았으면 past', () => {
    const snap = snapshot([room('r1', 'a', 50)]);
    expect(buildRecap(snap).past).toBe(false);
    expect(buildRecap({ ...snap, collectedAt: at(2027, 1, 3) }).past).toBe(true);
  });

  it('표지 없이 모은 옛 기록(0.1.0)도 카드가 된다', () => {
    const snap = snapshot([room('r1', 'a', 50)]);
    delete snap.plots.a.imageUrl;
    expect(buildRecap(snap).hero).toEqual({ plotId: 'a', name: '플롯 A', imageUrl: null });
  });

  it('태그가 하나도 없으면 태그 카드를 뺀다', () => {
    const snap = snapshot([room('r1', 'a', 50)]);
    expect(buildRecap(snap).cards.map((card) => card.kind)).toEqual(['plot-count', 'top-plots', 'total-turns', 'summary', 'next-year']);
  });

  it('말을 건 방이 없으면 빈 카드 한 장', () => {
    expect(buildRecap(snapshot([room('r1', 'a', 0)])).cards).toEqual([{ kind: 'empty' }]);
    expect(buildRecap(snapshot([])).cards).toEqual([{ kind: 'empty' }]);
  });
});

describe('titleOf', () => {
  it('기록의 숫자로 칭호를 고르고 까닭을 적는다', () => {
    expect(titleOf(7, 1967, 1322, 5.6)).toEqual({ name: '한 이야기 정주행러', reason: '1위 이야기에서만 1,322턴' });
    expect(titleOf(1058, 9000, 400, 26)).toEqual({ name: '이야기 수집가', reason: '말을 건 플롯만 1,058개' });
    expect(titleOf(30, 4000, 500, 11.4)).toEqual({ name: '지치지 않는 이야기꾼', reason: '하루 평균 11턴' });
    expect(titleOf(5, 60, 15, 0.2)).toEqual({ name: '느긋한 탐험가', reason: '플롯 5개를 내 속도로' });
  });

  it('플롯이 한두 개면 한 이야기에 몰리는 게 당연하므로 정주행러로 보지 않는다', () => {
    expect(titleOf(1, 60, 60, 0.2).name).toBe('느긋한 탐험가');
  });
});

describe('plotsOf', () => {
  it('플롯이 나오는 카드에서만 돌아갈 곳을 준다', () => {
    const snap = snapshot([room('r1', 'a', 50), room('r2', 'b', 30)], { a: ['로맨스'] });
    const ids = buildRecap(snap).cards.map((card) => plotsOf(card).map((plot) => plot.plotId));
    expect(ids).toEqual([[], ['a', 'b'], [], [], [], ['a', 'b']]);
  });
});

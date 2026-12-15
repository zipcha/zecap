// 결산 계산. Snapshot을 받아 카드를 만든다. 화면도 크롬 API도 모른다.
import { fullTitle, plotTitle, tagTitle, turnTitle } from './titles';
import type { Card, PlotRef, Recap, Snapshot } from './types';

export const UNKNOWN_PLOT = '이름 없는 플롯';
/** 태그는 많이 대화한 플롯 이만큼에서만 받아 온다 */
export const TAG_PLOTS = 30;
const TOP_PLOTS = 3;
const TOP_TAGS = 5;
/** 첫 카드에 늘어놓을 표지 수 */
export const COVER_PLOTS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 어느 해의 결산인가. 1월에 열면 막 끝난 해를 돌아본다 */
export function recapYear(now: Date): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

export function yearRange(year: number): { from: number; to: number } {
  return { from: new Date(year, 0, 1).getTime(), to: new Date(year + 1, 0, 1).getTime() };
}

const byName = (a: string, b: string) => a.localeCompare(b, 'ko');

export type PlotTotal = PlotRef & { turns: number; roomId: string };

/**
 * 플롯별로 턴 수를 더해 많은 순으로. 동점은 이름순. 한 번도 말을 걸지 않은 플롯은 뺀다.
 * roomId는 그 플롯에서 가장 많이 대화한 방이다 (태그를 받아 올 때 쓴다).
 */
export function plotTotals(snapshot: Snapshot): PlotTotal[] {
  const total = new Map<string, { turns: number; roomId: string; best: number }>();
  for (const room of snapshot.rooms) {
    if (room.turns <= 0) continue;
    const seen = total.get(room.plotId);
    if (!seen) total.set(room.plotId, { turns: room.turns, roomId: room.roomId, best: room.turns });
    else {
      seen.turns += room.turns;
      if (room.turns > seen.best) Object.assign(seen, { roomId: room.roomId, best: room.turns });
    }
  }
  return [...total]
    .map(([plotId, { turns, roomId }]) => ({ plotId, name: snapshot.plots[plotId]?.name || UNKNOWN_PLOT, imageUrl: snapshot.plots[plotId]?.imageUrl ?? null, turns, roomId }))
    .sort((a, b) => b.turns - a.turns || byName(a.name, b.name));
}

/** 하루 평균 턴 수. 그 해가 아직 안 끝났으면 모은 날까지로 나눈다 */
export function turnsPerDay(turns: number, year: number, collectedAt: number): number {
  const { from, to } = yearRange(year);
  const until = Math.min(Math.max(collectedAt, from + DAY_MS), to);
  return turns / Math.round((until - from) / DAY_MS);
}

/**
 * 태그를 받아 온 플롯 가운데 그 태그가 붙은 플롯의 비율. 많은 순으로 n개.
 * 태그는 플롯마다 여러 개라 비율을 다 더해도 100%가 아니다.
 */
export function tagShare(snapshot: Snapshot, n = TOP_TAGS): { items: { tag: string; plots: number; share: number }[]; basis: number } {
  const tagged = plotTotals(snapshot).filter((plot) => snapshot.plots[plot.plotId]?.tags);
  const count = new Map<string, number>();
  for (const plot of tagged) {
    const tags = new Set(snapshot.plots[plot.plotId].tags!.map((tag) => tag.replace(/^#/, '').trim()));
    for (const tag of tags) if (tag) count.set(tag, (count.get(tag) ?? 0) + 1);
  }
  const items = [...count]
    .map(([tag, plots]) => ({ tag, plots, share: plots / tagged.length }))
    .sort((a, b) => b.plots - a.plots || byName(a.tag, b.tag))
    .slice(0, n);
  return { items, basis: tagged.length };
}

const refOf = ({ plotId, name, imageUrl }: PlotRef): PlotRef => ({ plotId, name, imageUrl });

/** 직접 고른 플롯이 있으면 맨 앞으로. 나머지 순서는 그대로 */
export function pickFirst<T extends PlotRef>(items: T[], pick: string | null): T[] {
  return [...items.filter((item) => item.plotId === pick), ...items.filter((item) => item.plotId !== pick)];
}

/** 그 카드에서 "돌아가기"로 갈 수 있는 플롯들 */
export function plotsOf(card: Card): PlotRef[] {
  switch (card.kind) {
    case 'top-plots':
    case 'next-year':
      return card.items.map(refOf);
    case 'summary':
      return card.covers;
    default:
      return [];
  }
}

export function buildRecap(snapshot: Snapshot): Recap {
  const { year } = snapshot;
  const past = snapshot.collectedAt >= yearRange(year).to;
  const totals = plotTotals(snapshot);
  if (totals.length === 0) return { year, past, hero: null, titles: 2, cards: [{ kind: 'empty' }] };

  const top = totals.slice(0, TOP_PLOTS).map((plot) => ({ ...refOf(plot), turns: plot.turns }));
  const turns = totals.reduce((sum, plot) => sum + plot.turns, 0);
  const tags = tagShare(snapshot);

  const perDay = turnsPerDay(turns, year, snapshot.collectedAt);

  const cards: Card[] = [
    { kind: 'plot-count', plots: totals.length, covers: totals.slice(0, COVER_PLOTS).map(refOf), title: plotTitle(totals.length) },
    { kind: 'top-plots', items: top },
    { kind: 'total-turns', turns, perDay, longest: top[0], title: turnTitle(top[0].turns) },
  ];
  const topTag = tags.items[0]?.tag ?? null;
  if (topTag) cards.push({ kind: 'tags', ...tags, title: tagTitle(topTag) });
  // 하나뿐이면 고를 것이 없다
  if (top.length > 1) cards.push({ kind: 'pick', items: top.map(refOf) });
  cards.push({
    kind: 'summary',
    plots: totals.length,
    turns,
    covers: top.map(refOf),
    tags: tags.items.slice(0, 3).map((item) => item.tag),
    title: fullTitle(totals.length, top[0].turns, topTag),
  });
  cards.push({ kind: 'next-year', items: top.map(refOf) });
  return { year, past, hero: refOf(totals[0]), titles: topTag ? 3 : 2, cards };
}

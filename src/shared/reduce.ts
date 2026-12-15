// 제타 응답에서 숫자와 ID만 꺼낸다. 대화 원문이 실린 응답은 여기서 끝나고, 꺼낸 값만 밖으로 나간다.
// 모양이 다르면 던지지 않고 그 항목을 건너뛴다 (제타가 키를 바꿔도 결산 전체가 멈추지 않게).

import { coverUrl } from './zeta-map';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const timeOf = (value: unknown): number | null => {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(ms) ? null : ms;
};

export type ListedRoom = { roomId: string; plotId: string; plotName: string; imageUrl: string | null; lastChatAt: number };
export type ListPage = { rooms: ListedRoom[]; nextCursor: string | null };

/**
 * 대화 목록 한 쪽. 응답 글자를 그대로 받는다:
 * nextCursor가 19자리 숫자라 JSON.parse를 거치면 끝자리가 달라진다. 그래서 그것만 글자에서 직접 꺼낸다.
 */
export function reduceList(text: string): ListPage {
  const json: unknown = JSON.parse(text);
  const list = isObject(json) && Array.isArray(json.rooms) ? json.rooms : [];
  const rooms: ListedRoom[] = [];
  for (const item of list) {
    if (!isObject(item) || !isObject(item.plot)) continue;
    const lastChatAt = timeOf(item.updatedAt);
    if (typeof item.id !== 'string' || typeof item.plot.id !== 'string' || lastChatAt === null) continue;
    rooms.push({
      roomId: item.id,
      plotId: item.plot.id,
      plotName: typeof item.plot.name === 'string' ? item.plot.name : '',
      imageUrl: coverUrl(item.plot.imageUrl),
      lastChatAt,
    });
  }
  return { rooms, nextCursor: exactCursor(text, isObject(json) ? json.nextCursor : null) };
}

/**
 * 글자에서 nextCursor 키를 찾는다. 메시지 글 안에 같은 낱말이 있어도 그쪽은 따옴표가 \"로 적혀 있어 걸리지 않는다.
 * 못 찾으면 parse된 값으로 물러난다 (끝자리가 조금 달라질 수 있지만 멈추는 것보다 낫다).
 */
function exactCursor(text: string, parsed: unknown): string | null {
  const found = [...text.matchAll(/"nextCursor"\s*:\s*(null|"[^"]*"|\d+)/g)].pop()?.[1];
  if (found === undefined) return parsed === null || parsed === undefined ? null : String(parsed);
  return found === 'null' ? null : found.replace(/^"|"$/g, '') || null;
}

export type CountPage = {
  /** 이 쪽에서 그 기간에 내가 보낸 메시지 수 */
  turns: number;
  /** 이 쪽에서 가장 옛 메시지의 시각. 기간보다 앞이면 더 넘길 필요가 없다 */
  oldest: number | null;
  nextCursor: string | null;
};

/** 메시지 한 쪽에서 [from, to) 사이에 내가 보낸 메시지 수만 센다. 글은 보지 않는다 */
export function reduceMessages(json: unknown, from: number, to: number): CountPage {
  const list = isObject(json) && Array.isArray(json.messages) ? json.messages : [];
  let turns = 0;
  let oldest: number | null = null;
  for (const item of list) {
    if (!isObject(item)) continue;
    const time = timeOf(item.messageTime);
    if (time === null) continue;
    if (oldest === null || time < oldest) oldest = time;
    if (isObject(item.sender) && item.sender.type === 'USER' && time >= from && time < to) turns += 1;
  }
  const next = isObject(json) ? json.nextCursor : null;
  return { turns, oldest, nextCursor: typeof next === 'string' && next ? next : null };
}

/** 방 상세에서 플롯의 해시태그만 꺼낸다 */
export function reduceTags(json: unknown): string[] {
  const plot = isObject(json) && isObject(json.plot) ? json.plot : null;
  const tags = plot && Array.isArray(plot.hashtags) ? plot.hashtags : [];
  return tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.replace(/^#/, '').trim()).filter(Boolean);
}

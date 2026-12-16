// 수집 순서를 진행한다: 대화 목록 → 방마다 턴 수 → 많이 대화한 플롯의 태그.
// 제타에 직접 묻지 않고 send(제타 탭의 content script)에 묻는다. 그래서 브라우저 없이 테스트할 수 있다.
import type { Answer, AnswerOf, Ask, Send } from '../shared/protocol';
import { plotTotals, TAG_PLOTS, yearRange } from '../shared/recap';
import type { ListedRoom } from '../shared/reduce';
import type { Cache, Snapshot } from '../shared/types';

/** 한꺼번에 묻는 방의 수. 제타에 부담을 주지 않으려고 작게 둔다 */
const PARALLEL = 6;
/** 방 하나를 끝낼 때마다 쉬는 시간. 쉬지 않으면 1초에 30번 넘게 묻게 된다 (docs/spike.md) */
export const ROOM_GAP_MS = 100;
/** 실패했을 때 다시 묻기 전에 기다리는 시간. 다 쓰면 포기한다 */
const RETRY_WAITS_MS = [1000, 3000, 8000];
/** 이만큼 셀 때마다 중간 저장 (도중에 끊겨도 이어서 할 수 있게) */
const SAVE_EVERY = 25;

export type Progress =
  | { step: 'list'; rooms: number }
  | { step: 'count'; done: number; total: number }
  | { step: 'tags'; done: number; total: number };

/** auth = 로그인이 풀림, unreachable = 제타 탭에 닿지 못함, refused = 제타가 계속 거절함 */
export class CollectError extends Error {
  constructor(public reason: 'auth' | 'unreachable' | 'refused') {
    super(reason);
  }
}

/**
 * 그 방이 없다 (404, 410). 다시 물어도 같으므로 그 방만 건너뛴다.
 * 403은 넣지 않는다: 요청이 통째로 막힌 것일 수 있어서, 건너뛰면 남은 방이 전부 0턴으로 남는다.
 */
class Gone extends Error {}
const isGone = (status: number | undefined) => status === 404 || status === 410;

export type Deps = {
  send: Send;
  year: number;
  now: () => number;
  cache: Cache;
  saveCache: (cache: Cache) => Promise<void>;
  onProgress: (progress: Progress) => void;
  sleep?: (ms: number) => Promise<void>;
};

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 한 번 묻고, 잠깐의 실패면 기다렸다 다시 묻는다 */
async function ask<A extends Ask>(deps: Deps, question: A): Promise<Extract<AnswerOf<A>, { ok: true }>['data']> {
  const sleep = deps.sleep ?? realSleep;
  let reason: CollectError['reason'] = 'unreachable';
  for (let attempt = 0; ; attempt++) {
    try {
      const answer = (await deps.send(question)) as Answer<unknown> | undefined;
      if (answer?.ok) return answer.data as never;
      if (answer?.reason === 'auth') throw new CollectError('auth');
      if (answer?.reason === 'bad' || isGone(answer?.status)) throw new Gone();
      reason = answer ? 'refused' : 'unreachable';
    } catch (error) {
      if (error instanceof CollectError || error instanceof Gone) throw error;
      reason = 'unreachable';
    }
    if (attempt >= RETRY_WAITS_MS.length) throw new CollectError(reason);
    await sleep(RETRY_WAITS_MS[attempt]);
  }
}

/** 일을 PARALLEL개씩 나란히 돌린다. 하나가 실패하면 나머지도 새 일을 잡지 않는다 */
async function pool<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++];
      try {
        await work(item);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
}

/** 그 해에 대화한 방을 전부 받는다. 최근 순으로 오므로 그 해보다 앞선 방이 나오면 멈춘다 */
async function listRooms(deps: Deps, from: number): Promise<ListedRoom[]> {
  const rooms = new Map<string, ListedRoom>();
  let cursor: string | null = null;
  for (;;) {
    // 목록을 못 받으면 건너뛸 수 있는 것이 없다
    const page: { rooms: ListedRoom[]; nextCursor: string | null } = await ask(deps, { type: 'zyr:list', cursor }).catch((error) => {
      throw error instanceof Gone ? new CollectError('refused') : error;
    });
    for (const room of page.rooms) if (room.lastChatAt >= from) rooms.set(room.roomId, room);
    deps.onProgress({ step: 'list', rooms: rooms.size });
    // 쪽의 마지막 방으로 판단한다. 고정한 방이 시각과 상관없이 맨 위에 올 수 있어서다
    const last = page.rooms.at(-1);
    const reachedOlder = last === undefined || last.lastChatAt < from;
    // 같은 커서가 돌아오면 끝없이 돌게 되므로 멈춘다
    if (reachedOlder || !page.nextCursor || page.nextCursor === cursor) break;
    cursor = page.nextCursor;
  }
  return [...rooms.values()];
}

/** 방 하나에서 그 해에 내가 보낸 메시지 수. 그 해보다 앞선 메시지가 나오면 더 넘기지 않는다 */
async function countTurns(deps: Deps, roomId: string, from: number, to: number): Promise<number> {
  let turns = 0;
  let cursor: string | null = null;
  for (;;) {
    const page: { turns: number; oldest: number | null; nextCursor: string | null } = await ask(deps, { type: 'zyr:count', roomId, cursor, from, to });
    turns += page.turns;
    const reachedOlder = page.oldest !== null && page.oldest < from;
    if (reachedOlder || !page.nextCursor || page.nextCursor === cursor) return turns;
    cursor = page.nextCursor;
  }
}

export async function collect(deps: Deps): Promise<Snapshot> {
  const { year, cache } = deps;
  const { from, to } = yearRange(year);

  const rooms = await listRooms(deps, from);

  // 마지막 대화 시각이 그대로인 방은 지난번에 센 값을 쓴다. 못 센 방(null)은 다시 물어본다
  const fresh = (room: ListedRoom) => {
    const kept = cache.counts[room.roomId];
    return kept !== undefined && kept.turns !== null && kept.year === year && kept.lastChatAt === room.lastChatAt;
  };
  for (const roomId of Object.keys(cache.counts)) if (cache.counts[roomId].year !== year) delete cache.counts[roomId];

  let done = rooms.filter(fresh).length;
  deps.onProgress({ step: 'count', done, total: rooms.length });
  await pool(rooms.filter((room) => !fresh(room)), async (room) => {
    const turns = await countTurns(deps, room.roomId, from, to).catch((error) => {
      if (error instanceof Gone) return null;
      throw error;
    });
    cache.counts[room.roomId] = { year, lastChatAt: room.lastChatAt, turns };
    done += 1;
    deps.onProgress({ step: 'count', done, total: rooms.length });
    if (done % SAVE_EVERY === 0) await deps.saveCache(cache);
    await (deps.sleep ?? realSleep)(ROOM_GAP_MS);
  }).finally(() => deps.saveCache(cache));

  const snapshot: Snapshot = {
    year,
    collectedAt: deps.now(),
    rooms: rooms.map((room) => ({ roomId: room.roomId, plotId: room.plotId, turns: cache.counts[room.roomId].turns ?? 0, lastChatAt: room.lastChatAt })),
    plots: {},
    skipped: rooms.filter((room) => cache.counts[room.roomId].turns === null).length,
  };
  for (const room of rooms) snapshot.plots[room.plotId] = { plotId: room.plotId, name: room.plotName, imageUrl: room.imageUrl, tags: null };

  const top = plotTotals(snapshot).slice(0, TAG_PLOTS);
  let tagged = top.filter((plot) => cache.tags[plot.plotId]).length;
  deps.onProgress({ step: 'tags', done: tagged, total: top.length });
  await pool(top.filter((plot) => !cache.tags[plot.plotId]), async (plot) => {
    cache.tags[plot.plotId] = await ask(deps, { type: 'zyr:tags', roomId: plot.roomId }).catch((error) => {
      if (error instanceof Gone) return [];
      throw error;
    });
    tagged += 1;
    deps.onProgress({ step: 'tags', done: tagged, total: top.length });
  }).finally(() => deps.saveCache(cache));
  for (const plot of top) snapshot.plots[plot.plotId].tags = cache.tags[plot.plotId];

  return snapshot;
}

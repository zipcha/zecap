// 실제 제타에서 수집 코드를 작은 표본으로 돌려 보는 도구. 확장을 설치하지 않고, 로그인된 제타 탭의 콘솔에서 실행한다.
// 확장과 같은 코드(answer, collect)를 쓰고, 목록을 앞의 몇 쪽에서 끊는다. 결과로는 합계만 남긴다 (이름·내용 없음).
// 빌드: npx esbuild tools/live-sample.ts --bundle --format=iife --minify --outfile=<저장소 밖 경로>
import type { Ask, Send } from '../src/shared/protocol';
import { plotTotals, recapYear } from '../src/shared/recap';
import { collect } from '../src/recap/collect';
import { answer } from '../src/top/answer';

async function run(listPages: number) {
  const asked: Record<string, number> = {};
  let listSeen = 0;
  const send = (async (ask: Ask) => {
    asked[ask.type] = (asked[ask.type] ?? 0) + 1;
    const reply = await answer(ask);
    // 표본만 보려고 목록을 앞쪽에서 끊는다
    if (ask.type === 'zyr:list' && reply.ok && ++listSeen >= listPages) (reply.data as { nextCursor: string | null }).nextCursor = null;
    return reply;
  }) as Send;

  const started = performance.now();
  const snapshot = await collect({
    send,
    year: recapYear(new Date()),
    now: Date.now,
    cache: { counts: {}, tags: {} },
    saveCache: async () => {},
    onProgress: () => {},
  });
  const totals = plotTotals(snapshot);
  const turns = snapshot.rooms.map((room) => room.turns);
  const bucket = (min: number, max: number) => turns.filter((t) => t >= min && t <= max).length;
  return {
    seconds: Math.round((performance.now() - started) / 100) / 10,
    asked,
    rooms: snapshot.rooms.length,
    skipped: snapshot.skipped,
    plotsPlayed: totals.length,
    totalTurns: turns.reduce((a, b) => a + b, 0),
    maxTurns: Math.max(0, ...turns),
    turnBuckets: { zero: bucket(0, 0), upTo10: bucket(1, 10), upTo100: bucket(11, 100), over100: bucket(101, Infinity) },
    plotsWithTags: Object.values(snapshot.plots).filter((plot) => plot.tags && plot.tags.length > 0).length,
    tagsFetched: Object.values(snapshot.plots).filter((plot) => plot.tags).length,
  };
}

(window as unknown as { __zyrSample: unknown }).__zyrSample = { state: 'idle' };
(window as unknown as { __zyrRun: (pages: number) => void }).__zyrRun = (pages) => {
  const out = window as unknown as { __zyrSample: unknown };
  out.__zyrSample = { state: 'running' };
  run(pages).then(
    (result) => (out.__zyrSample = { state: 'done', result }),
    (error) => (out.__zyrSample = { state: 'failed', reason: (error as { reason?: string }).reason ?? String(error) }),
  );
};

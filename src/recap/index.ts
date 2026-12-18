// 결산 화면: 기록이 없으면 모으고, 있으면 카드를 만들어 한 장씩 넘겨 보여 준다.
import { buildRecap, recapYear } from '../shared/recap';
import type { Cache, Snapshot } from '../shared/types';
import { collect, CollectError, type Progress } from './collect';
import { demoSnapshot } from './demo';
import { drawNight } from './night';
import { showCards } from './show';
import { connectZeta } from './tabs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// 확장 밖(로컬 서버)에서 열면 chrome.storage가 없다. 그때는 예시 데이터로 그린다
const inExtension = typeof chrome !== 'undefined' && !!chrome.storage;
const isDemo = new URLSearchParams(location.search).has('demo') || !inExtension;

const PROBLEMS: Record<CollectError['reason'], string> = {
  auth: '제타에 로그인되어 있지 않아요. 제타에 로그인한 뒤 다시 눌러 주세요.',
  unreachable: '제타 화면에 연결하지 못했어요. 제타 탭을 새로고침한 뒤 다시 눌러 주세요.',
  refused: '제타가 요청에 답하지 않아요. 잠시 뒤 다시 눌러 주세요. 그때까지 센 것은 저장해 두었어요.',
};

function describe(progress: Progress): string {
  switch (progress.step) {
    case 'list':
      return `대화 목록을 받는 중… (방 ${progress.rooms.toLocaleString('ko-KR')}개)`;
    case 'count':
      return `턴 수를 세는 중… ${progress.done.toLocaleString('ko-KR')} / ${progress.total.toLocaleString('ko-KR')} (${Math.floor(progress.done * 100 / Math.max(progress.total, 1))}%)`;
    case 'tags':
      return `태그를 받는 중… ${progress.done} / ${progress.total}`;
  }
}

/** 제타에서 기록을 모아 저장한다. 끝나면 화면을 다시 열어 카드를 보여 준다 */
async function gather(year: number) {
  const button = $<HTMLButtonElement>('gather');
  const status = $('status');
  const meter = $<HTMLProgressElement>('meter');
  button.disabled = true;
  meter.hidden = true;
  status.textContent = '제타에 연결하는 중…';

  let zeta: Awaited<ReturnType<typeof connectZeta>> | null = null;
  try {
    zeta = await connectZeta();
    const stored = await chrome.storage.local.get('cache');
    const cache = (stored.cache as Cache | undefined) ?? { counts: {}, tags: {} };
    const snapshot = await collect({
      send: zeta.send,
      year,
      now: Date.now,
      cache,
      saveCache: (next) => chrome.storage.local.set({ cache: next }),
      onProgress: (progress) => {
        status.textContent = describe(progress);
        meter.hidden = progress.step === 'list';
        if (progress.step !== 'list') {
          meter.max = Math.max(progress.total, 1);
          meter.value = progress.done;
        }
      },
    });
    await chrome.storage.local.set({ snapshot });
    location.reload();
  } catch (error) {
    meter.hidden = true;
    status.textContent = error instanceof CollectError ? PROBLEMS[error.reason] : '알 수 없는 문제가 생겼어요. 다시 눌러 주세요.';
    button.disabled = false;
    button.textContent = '다시 시도';
  } finally {
    await zeta?.close();
  }
}

/** 시작 화면 위의 모닥불 풍경. 기록을 모으는 동안 심심하지 않게 계속 움직인다 */
function lightHearth() {
  const canvas = $<HTMLCanvasElement>('hearth');
  const ctx = canvas.getContext('2d')!;
  let tick = 40;
  const paint = () => drawNight(ctx, canvas.width, canvas.height, tick++, { x: 108, y: 8 });
  paint();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => $('start').hidden || paint(), 120);
}

async function main() {
  lightHearth();
  const year = recapYear(new Date());
  $('gather').addEventListener('click', () => void gather(year));
  $('again').addEventListener('click', () => {
    $('viewer').hidden = true;
    $('side').hidden = true;
    $('start').hidden = false;
    void gather(year);
  });

  let snapshot: Snapshot | null;
  if (isDemo) snapshot = demoSnapshot(year);
  else snapshot = ((await chrome.storage.local.get('snapshot')).snapshot as Snapshot | undefined) ?? null;

  // 지난해에 모아 둔 기록은 올해 결산이 아니다
  if (!snapshot || snapshot.year !== year) {
    $('start').hidden = false;
    return;
  }
  // 캔버스는 글꼴을 기다려 주지 않는다. 카드를 그리기 전에 불러 두고, 못 불러오면 다른 글꼴로라도 보여 준다
  await document.fonts.load("500 40px 'Pretendard'", '가').catch(() => {});
  $('demo').hidden = !isDemo;
  $('again').hidden = isDemo;
  $('mine').hidden = !(isDemo && inExtension);
  // 0.1.0에서 모은 기록에는 표지 주소가 없다
  $('no-covers').hidden = isDemo || Object.values(snapshot.plots).some((plot) => plot.imageUrl !== undefined);
  if (snapshot.skipped > 0) {
    $('skipped').textContent = `방 ${snapshot.skipped.toLocaleString('ko-KR')}개는 제타가 메시지를 내주지 않아 세지 못했어요.`;
    $('skipped').hidden = false;
  }

  // 고른 플롯은 해마다 따로 기억한다. 예시 화면에서 고른 것은 저장하지 않는다
  const saved = isDemo ? null : ((await chrome.storage.local.get('pick')).pick as { year: number; plotId: string } | undefined);
  showCards(buildRecap(snapshot), saved?.year === year ? saved.plotId : null, (plotId) => {
    if (isDemo) return;
    if (plotId === null) void chrome.storage.local.remove('pick');
    else void chrome.storage.local.set({ pick: { year, plotId } });
  });
}

void main();

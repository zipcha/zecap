// 결산 화면: 기록이 없으면 모으고, 있으면 카드를 만들어 한 장씩 넘겨 보여 준다.
import { buildRecap, plotsOf, recapYear } from '../shared/recap';
import type { Cache, Recap, Snapshot } from '../shared/types';
import { plotUrl } from '../shared/zeta-url';
import { collect, CollectError, type Progress } from './collect';
import { coverLoader } from './covers';
import { demoSnapshot } from './demo';
import { drawCard } from './draw';
import { canSend, fileName, savePng, saveForStory, sendToApp, shareToX } from './save';
import { connectZeta } from './tabs';

const WHEEL_GAP_MS = 450;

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
      return `턴 수를 세는 중… ${progress.done.toLocaleString('ko-KR')} / ${progress.total.toLocaleString('ko-KR')}`;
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

function showCards(recap: Recap) {
  const canvas = $<HTMLCanvasElement>('card');
  const ctx = canvas.getContext('2d')!;
  const prev = $<HTMLButtonElement>('prev');
  const next = $<HTMLButtonElement>('next');
  const links = $('links');
  const progress = $('progress');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let index = 0;

  // 표지는 늦게 도착한다. 도착할 때마다 지금 카드를 다시 그린다
  const coverOf = coverLoader(() => drawCard(ctx, recap, index, coverOf));

  progress.replaceChildren(...recap.cards.map(() => document.createElement('span')));

  const show = (to: number) => {
    const moved = to !== index;
    if (moved) $('shared').textContent = '';
    index = Math.min(Math.max(to, 0), recap.cards.length - 1);
    drawCard(ctx, recap, index, coverOf);
    if (moved && !calm) {
      canvas.animate([{ opacity: 0.2, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }

    [...progress.children].forEach((bar, i) => bar.classList.toggle('on', i <= index));
    prev.disabled = index === 0;
    next.disabled = index === recap.cards.length - 1;
    canvas.setAttribute('aria-label', `결산 카드 ${index + 1} / ${recap.cards.length}`);

    links.replaceChildren(
      ...plotsOf(recap.cards[index]).map((plot) => {
        const link = document.createElement('a');
        link.className = 'action';
        link.href = plotUrl(plot.plotId);
        link.target = '_blank';
        link.rel = 'noopener';
        const label = document.createElement('small');
        label.textContent = '이 플롯으로 돌아가기';
        link.append(label, plot.name);
        return link;
      }),
    );
  };

  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));

  addEventListener('keydown', (event) => {
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) show(index + 1);
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) show(index - 1);
    else return;
    event.preventDefault();
  });

  let lastWheel = 0;
  $('stage').addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.timeStamp - lastWheel < WHEEL_GAP_MS) return;
      lastWheel = event.timeStamp;
      show(index + (event.deltaY > 0 ? 1 : -1));
    },
    { passive: false },
  );

  // 공유는 어느 카드에서나 된다. 지금 보이는 카드가 나간다
  const share = (id: string, work: (name: string) => Promise<string>) =>
    $(id).addEventListener('click', () => {
      work(fileName(recap.year, index)).then(
        (guide) => ($('shared').textContent = guide),
        () => ($('shared').textContent = '이미지를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'),
      );
    });
  share('save', (name) => savePng(canvas, name).then(() => ''));
  share('to-story', (name) => saveForStory(canvas, name));
  share('to-x', (name) => shareToX(canvas, recap, name));
  share('to-app', (name) => sendToApp(canvas, name));
  $('to-app').hidden = !canSend();

  $('viewer').hidden = false;
  $('side').hidden = false;
  show(0);
}

async function main() {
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
  await document.fonts.ready;
  $('demo').hidden = !isDemo;
  $('again').hidden = isDemo;
  $('mine').hidden = !(isDemo && inExtension);
  // 0.1.0에서 모은 기록에는 표지 주소가 없다
  $('no-covers').hidden = isDemo || Object.values(snapshot.plots).some((plot) => plot.imageUrl !== undefined);
  if (snapshot.skipped > 0) {
    $('skipped').textContent = `방 ${snapshot.skipped.toLocaleString('ko-KR')}개는 제타가 메시지를 내주지 않아 세지 못했어요.`;
    $('skipped').hidden = false;
  }
  showCards(buildRecap(snapshot));
}

void main();

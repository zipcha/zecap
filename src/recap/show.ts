// 카드를 넘기는 순서: 시작 화면 → 1번은 질문 먼저 → 카드마다 조금씩 공개 → 올해의 플롯 고르기 → 요약 카드는 뒷면에서 뒤집기.
// 한 번 본 카드로 돌아오면 공개를 되풀이하지 않는다. 움직임을 줄이도록 설정한 사람에게는 처음부터 다 보여 준다.
import { pickFirst, plotsOf } from '../shared/recap';
import type { PlotRef, Recap } from '../shared/types';
import { plotUrl } from '../shared/zeta-url';
import { coverLoader } from './covers';
import { DONE, drawBack, drawCard, drawIntro, drawQuestion, revealMs, rowArea } from './draw';
import { canSend, fileName, savePng, saveForStory, sendToApp, shareToX } from './save';
import { HEIGHT, WIDTH } from './stage';

const WHEEL_GAP_MS = 450;
/** 눈과 불빛이 한 박자 움직이는 시간. 도트 그림이라 느려도 어색하지 않고, 컴퓨터가 덜 바쁘다 */
const TICK_MS = 110;
const FLIP_MS = 260;
const INTRO = -1;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function linkTo(plot: PlotRef): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = plotUrl(plot.plotId);
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

/** 카드에 그려진 i번째 줄 위에 누를 곳을 겹쳐 놓는다 */
function place(element: HTMLElement, kind: 'pick' | 'next-year', i: number) {
  for (const [side, ratio] of Object.entries(rowArea(kind, i))) element.style.setProperty(side, `${ratio * 100}%`);
}

/** pick = 전에 고른 올해의 플롯. 새로 고르면 onPick으로 알려 준다 */
export function showCards(recap: Recap, pick: string | null, onPick: (plotId: string) => void) {
  const canvas = $<HTMLCanvasElement>('card');
  const ctx = canvas.getContext('2d')!;
  const prev = $<HTMLButtonElement>('prev');
  const next = $<HTMLButtonElement>('next');
  const progress = $('progress');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let index = INTRO;
  let openedAt = 0;
  let flipping = false;
  let lastTick = -1;
  /** 공개가 끝난 카드들 */
  const seen = new Set<number>();
  /** 질문에 답했거나 뒤집은 카드 */
  const unlocked = new Set<number>();

  /** 아직 열지 않은 카드의 앞장 */
  const lock = (): 'question' | 'back' | null => {
    if (index < 0 || unlocked.has(index)) return null;
    const { kind } = recap.cards[index];
    return kind === 'plot-count' ? 'question' : kind === 'summary' ? 'back' : null;
  };
  const coverOf = coverLoader(() => paint(performance.now()));

  function paint(now: number) {
    const tick = calm ? DONE.tick : Math.floor(now / TICK_MS);
    lastTick = tick;
    if (index === INTRO) return drawIntro(ctx, recap, tick);
    const moment = { t: seen.has(index) ? Infinity : now - openedAt, tick, live: true, pick };
    if (lock() === 'question') return drawQuestion(ctx, recap, index, coverOf, moment);
    if (lock() === 'back') return drawBack(ctx, tick);
    drawCard(ctx, recap, index, coverOf, moment);
  }

  function loop(now: number) {
    const revealing = index >= 0 && !lock() && !seen.has(index);
    if (revealing && now - openedAt >= revealMs(recap.cards[index])) finish();
    else if (revealing || Math.floor(now / TICK_MS) !== lastTick) paint(now);
    requestAnimationFrame(loop);
  }

  /** 공개를 끝내고 다 채워진 카드를 보여 준다 */
  function finish() {
    seen.add(index);
    paint(performance.now());
    refresh();
  }

  function open() {
    openedAt = performance.now();
    if (calm && !lock()) seen.add(index);
    paint(openedAt);
    refresh();
  }

  /** 카드 밖의 것들: 진행 막대, 버튼, 링크 */
  function refresh() {
    const card = index >= 0 ? recap.cards[index] : null;
    const shown = seen.has(index);
    [...progress.children].forEach((bar, i) => bar.classList.toggle('on', i <= index));
    prev.disabled = index <= 0;
    next.disabled = index === recap.cards.length - 1 && shown;
    next.setAttribute('aria-label', index === INTRO ? '시작하기' : lock() === 'back' ? '카드 뒤집기' : lock() ? '숫자 확인하기' : '다음 카드');
    const label = index === INTRO ? '시작 화면' : lock() === 'back' ? '칭호가 든 카드의 뒷면' : lock() ? '질문: 말을 건 이야기는 모두 몇 개일까요?' : `결산 카드 ${index + 1} / ${recap.cards.length}`;
    canvas.setAttribute('aria-label', label);

    // 카드보다 먼저 플롯 이름을 보여 주면 재미가 없다
    const plots = card && shown ? pickFirst(plotsOf(card), pick) : [];
    $('links').replaceChildren(
      ...(card?.kind === 'summary' ? plots.slice(0, 1) : []).map((plot) => {
        const link = linkTo(plot);
        link.className = 'action';
        const small = document.createElement('small');
        small.textContent = '이 플롯으로 돌아가기';
        link.append(small, plot.name);
        return link;
      }),
    );
    $('share').hidden = index === INTRO || !!lock();
    // 옆의 버튼들은 뒤집은 요약 카드에서만 보인다. 그 밖에는 카드만 가운데에 있다.
    // 빈 결산은 카드가 한 장뿐이라, 다시 모을 수 있게 그대로 둔다. 다시 모으는 중(viewer가 숨음)에는 꺼내지 않는다
    $('side').hidden = $('viewer').hidden || !!lock() || !(card?.kind === 'summary' || card?.kind === 'empty');

    // 마지막 카드에서는 카드 위의 세 줄이 그 플롯으로 가는 링크가 된다
    if (card?.kind === 'next-year') {
      $('picks').replaceChildren(
        ...plots.map((plot, i) => {
          const link = linkTo(plot);
          link.setAttribute('aria-label', `이 플롯으로 돌아가기: ${plot.name}`);
          place(link, 'next-year', i);
          return link;
        }),
      );
      return;
    }
    // 고르기 카드에서는 카드 위의 세 줄이 버튼이 된다
    $('picks').replaceChildren(
      ...(card?.kind === 'pick' ? card.items : []).map((plot, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', `올해의 플롯으로 고르기: ${plot.name}`);
        button.setAttribute('aria-pressed', String(plot.plotId === pick));
        place(button, 'pick', i);
        button.addEventListener('click', () => {
          pick = plot.plotId;
          onPick(plot.plotId);
          finish();
          ($('picks').children[i] as HTMLElement).focus({ preventScroll: true });
        });
        return button;
      }),
    );
  }

  async function flip() {
    if (flipping) return;
    flipping = true;
    const turn = (from: number, to: number, easing: string) =>
      canvas.animate([{ transform: `perspective(1400px) rotateY(${from}deg)` }, { transform: `perspective(1400px) rotateY(${to}deg)` }], { duration: FLIP_MS, easing }).finished;
    if (!calm) await turn(0, 90, 'ease-in');
    unlocked.add(index);
    open();
    if (!calm) await turn(-90, 0, 'ease-out');
    flipping = false;
  }

  function go(to: number) {
    if (flipping || to < 0 || to >= recap.cards.length) return;
    index = to;
    $('shared').textContent = '';
    open();
    if (!calm) canvas.animate([{ opacity: 0.2, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }

  /** 앞으로: 질문이면 답을 보여 주고, 뒷면이면 뒤집고, 공개 중이면 건너뛰고, 다 봤으면 다음 카드로 */
  function forward() {
    if (flipping) return;
    if (index === INTRO) go(0);
    else if (lock() === 'back') void flip();
    else if (lock()) {
      unlocked.add(index);
      open();
    }
    else if (!seen.has(index)) finish();
    else go(index + 1);
  }
  const back = () => index > 0 && go(index - 1);

  prev.addEventListener('click', back);
  next.addEventListener('click', forward);
  addEventListener('keydown', (event) => {
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) forward();
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) back();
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
      if (event.deltaY > 0) forward();
      else back();
    },
    { passive: false },
  );

  // 화면의 움직임과 상관없이 다 채워진 카드를 따로 그려서 내보낸다
  const finished = () => {
    const copy = document.createElement('canvas');
    copy.width = WIDTH;
    copy.height = HEIGHT;
    drawCard(copy.getContext('2d')!, recap, index, coverOf, { ...DONE, pick });
    return copy;
  };
  const share = (id: string, work: (image: HTMLCanvasElement, name: string) => Promise<string>) =>
    $(id).addEventListener('click', () => {
      work(finished(), fileName(recap.year, index)).then(
        (guide) => ($('shared').textContent = guide),
        () => ($('shared').textContent = '이미지를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'),
      );
    });
  share('save', (image, name) => savePng(image, name).then(() => ''));
  share('to-story', saveForStory);
  share('to-x', (image, name) => shareToX(image, recap, name));
  share('to-app', sendToApp);
  $('to-app').hidden = !canSend();

  progress.replaceChildren(...recap.cards.map(() => document.createElement('span')));
  $('viewer').hidden = false;
  open();
  if (!calm) requestAnimationFrame(loop);
}

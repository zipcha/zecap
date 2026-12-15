// 카드 한 장을 1080×1920 캔버스에 그린다. 화면에 보이는 것과 저장되는 PNG가 같은 그림이다.
import type { Card, Recap } from '../shared/types';
import { wrapText } from './wrap';

export const WIDTH = 1080;
export const HEIGHT = 1920;

const PAD = 96;
const INNER = WIDTH - PAD * 2;
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
const WHITE = '#ffffff';
const SOFT = 'rgba(255, 255, 255, 0.82)';
const FAINT = 'rgba(255, 255, 255, 0.6)';

type Ctx = CanvasRenderingContext2D;
type Theme = { from: string; to: string; accent: string; circles: [x: number, y: number, r: number][] };

const THEMES: Record<Card['kind'], Theme> = {
  'plot-count': { from: '#3a0ca3', to: '#b5179e', accent: '#ffd60a', circles: [[980, 260, 380], [60, 1560, 300]] },
  'top-plots': { from: '#03045e', to: '#0077b6', accent: '#90e0ef', circles: [[120, 200, 320], [1000, 1700, 420]] },
  'total-turns': { from: '#081c15', to: '#2d6a4f', accent: '#b7e4c7', circles: [[900, 1500, 460], [140, 380, 220]] },
  tags: { from: '#370617', to: '#bb3e03', accent: '#ffba08', circles: [[1020, 420, 300], [80, 1760, 360]] },
  'next-year': { from: '#10002b', to: '#5a189a', accent: '#e0aaff', circles: [[540, 1820, 520], [960, 180, 200]] },
  empty: { from: '#212529', to: '#495057', accent: '#dee2e6', circles: [[900, 300, 320]] },
};

const num = (value: number) => value.toLocaleString('ko-KR');

function setFont(ctx: Ctx, weight: number, size: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

type Style = { size: number; weight?: number; color?: string; align?: CanvasTextAlign };

function line(ctx: Ctx, text: string, x: number, y: number, { size, weight = 500, color = WHITE, align = 'left' }: Style) {
  setFont(ctx, weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

/** 여러 줄을 그리고 다음 글이 시작할 y를 돌려준다 */
function paragraph(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  { maxLines = Infinity, lineHeight = 1.3, ...style }: Style & { maxLines?: number; lineHeight?: number },
): number {
  setFont(ctx, style.weight ?? 500, style.size);
  const lines = wrapText((s) => ctx.measureText(s).width, text, maxWidth, maxLines);
  lines.forEach((content, i) => line(ctx, content, x, y + i * style.size * lineHeight, style));
  return y + lines.length * style.size * lineHeight;
}

/** 큰 숫자가 폭을 넘으면 글자 크기를 줄인다 */
function fitSize(ctx: Ctx, text: string, weight: number, size: number, maxWidth: number): number {
  setFont(ctx, weight, size);
  const width = ctx.measureText(text).width;
  return width <= maxWidth ? size : Math.floor((size * maxWidth) / width);
}

/** 큰 숫자와 그 옆에 붙는 작은 단위("개", "턴") */
function bigNumber(ctx: Ctx, value: number, unit: string, y: number, size: number, color: string) {
  const unitSize = Math.round(size * 0.32);
  setFont(ctx, 700, unitSize);
  const unitWidth = ctx.measureText(unit).width + 24;
  const text = num(value);
  const fitted = fitSize(ctx, text, 800, size, INNER - unitWidth);
  // 숫자와 단위의 바닥을 맞추려고 이 둘만 글자 밑선 기준으로 그린다
  const baseline = y + fitted * 0.8;
  ctx.textBaseline = 'alphabetic';
  line(ctx, text, PAD, baseline, { size: fitted, weight: 800, color });
  const width = ctx.measureText(text).width;
  line(ctx, unit, PAD + width + 24, baseline - unitSize * 0.08, { size: unitSize, weight: 700 });
  ctx.textBaseline = 'top';
  return y + fitted;
}

function frame(ctx: Ctx, theme: Theme, recap: Recap, index: number) {
  const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, theme.from);
  gradient.addColorStop(1, theme.to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  for (const [x, y, r] of theme.circles) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textBaseline = 'top';
  line(ctx, `${recap.year} 제타 결산`, PAD, PAD, { size: 36, weight: 700, color: SOFT });
  line(ctx, `${index + 1} / ${recap.cards.length}`, WIDTH - PAD, PAD, { size: 36, weight: 600, color: FAINT, align: 'right' });
  line(ctx, '비공식 팬 확장으로 만든 결산', PAD, HEIGHT - PAD - 32, { size: 32, color: FAINT });
}

export function drawCard(ctx: Ctx, recap: Recap, index: number): void {
  const card = recap.cards[index];
  const theme = THEMES[card.kind];
  // 해가 바뀐 뒤(1월)에 보면 "올해"가 아니다
  const when = recap.past ? `${recap.year}년` : '올해';

  ctx.save();
  frame(ctx, theme, recap, index);

  switch (card.kind) {
    case 'plot-count': {
      paragraph(ctx, `${when} 내가 즐긴 플롯`, PAD, 420, INNER, { size: 72, weight: 700 });
      const bottom = bigNumber(ctx, card.plots, '개', 580, 420, theme.accent);
      paragraph(ctx, '한 번 이상 말을 건 이야기들', PAD, bottom + 60, INNER, { size: 48, color: SOFT });
      break;
    }

    case 'top-plots': {
      let y = paragraph(ctx, `${when} 가장 길게 이어 온 이야기`, PAD, 300, INNER, { size: 76, weight: 700, lineHeight: 1.25 });
      y += 110;
      const indent = 170;
      card.items.forEach((item, i) => {
        line(ctx, String(i + 1), PAD, y - 20, { size: 170, weight: 800, color: theme.accent });
        const after = paragraph(ctx, item.name, PAD + indent, y, INNER - indent, { size: 62, weight: 700, maxLines: 2 });
        line(ctx, `${num(item.turns)}턴`, PAD + indent, after + 8, { size: 44, color: SOFT });
        y = Math.max(after + 8 + 44, y + 170) + 110;
      });
      break;
    }

    case 'total-turns': {
      // 목록에는 플롯마다 지금 대화방 하나만 나온다. 보관한 대화는 못 세므로 "보낸 메시지 전부"라고 말하지 않는다
      const top = paragraph(ctx, `지금 대화방에 남은 ${when}의 메시지`, PAD, 300, INNER, { size: 72, weight: 700 });
      const bottom = bigNumber(ctx, card.turns, '턴', top + 60, 340, theme.accent);
      const perDay = card.perDay.toLocaleString('ko-KR', { maximumFractionDigits: card.perDay < 10 ? 1 : 0 });
      const after = paragraph(ctx, `하루 평균 ${perDay}턴`, PAD, bottom + 90, INNER, { size: 78, weight: 700 });
      paragraph(ctx, '내가 보낸 메시지 하나가 한 턴이에요. 새로하기로 보관한 대화는 빠져 있어요', PAD, after + 40, INNER, { size: 44, color: SOFT });
      break;
    }

    case 'tags': {
      let y = paragraph(ctx, `${when} 내 취향 태그`, PAD, 300, INNER, { size: 76, weight: 700 });
      y = paragraph(ctx, `길게 이어 온 플롯 ${num(card.basis)}개에 붙어 있던 태그`, PAD, y + 24, INNER, { size: 40, color: SOFT });
      y += 130;
      const most = Math.max(...card.items.map((item) => item.plots));
      for (const item of card.items) {
        const count = `플롯 ${num(item.plots)}개`;
        setFont(ctx, 500, 40);
        const countWidth = ctx.measureText(count).width;
        paragraph(ctx, `#${item.tag}`, PAD, y, INNER - countWidth - 40, { size: 60, weight: 700, maxLines: 1 });
        line(ctx, count, WIDTH - PAD, y + 16, { size: 40, color: SOFT, align: 'right' });
        bar(ctx, PAD, y + 96, INNER, 28, item.plots / most, theme.accent);
        y += 212;
      }
      break;
    }

    case 'next-year': {
      const title = recap.past ? '올해도 이어 갈 이야기' : '내년에도 이어 갈 이야기';
      let y = paragraph(ctx, title, PAD, 360, INNER, { size: 88, weight: 800, lineHeight: 1.2 });
      y += 120;
      const indent = 90;
      for (const item of card.items) {
        line(ctx, '→', PAD, y, { size: 60, weight: 700, color: theme.accent });
        y = paragraph(ctx, item.name, PAD + indent, y, INNER - indent, { size: 60, weight: 700, maxLines: 2 }) + 70;
      }
      paragraph(ctx, '결산은 여기까지, 이야기는 계속', PAD, y + 50, INNER, { size: 44, color: SOFT });
      break;
    }

    case 'empty': {
      const y = paragraph(ctx, '아직 기록이 없어요', PAD, 700, INNER, { size: 88, weight: 800 });
      paragraph(ctx, `${recap.year}년에 나눈 대화가 생기면 여기에 결산이 만들어져요`, PAD, y + 40, INNER, { size: 46, color: SOFT });
      break;
    }
  }
  ctx.restore();
}

function bar(ctx: Ctx, x: number, y: number, width: number, height: number, ratio: number, color: string) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(height, width * ratio), height, height / 2);
  ctx.fill();
}

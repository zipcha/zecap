// 카드 한 장을 1080×1920 캔버스에 그린다. 화면에 보이는 것과 저장되는 PNG가 같은 그림이다.
// 콘셉트는 세이브 화면 하나다: 플롯 = 세이브 슬롯, 표지 = 슬롯 그림, 마지막 장 = CONTINUE?
import { COVER_PLOTS } from '../shared/recap';
import type { Card, PlotRef, Recap } from '../shared/types';
import type { CoverOf } from './covers';
import { cursor, flag, GLYPH_ROWS, panel, pixelCells, pixelText, steppedPath } from './pixel';
import { wrapText } from './wrap';

export const WIDTH = 1080;
export const HEIGHT = 1920;

const PAD = 80;
const INNER = WIDTH - PAD * 2;
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";

const INK = '#110e1d';
const PANEL = '#1d1830';
const EDGE = '#4a4070';
const HOLE = '#2c2546';
const SAVE = '#ffcf4a';
const WHITE = '#ffffff';
const SOFT = '#cdc6e3';
const FAINT = '#9a91b8';

type Ctx = CanvasRenderingContext2D;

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

/** 도트 숫자와 그 옆의 한글 단위. 폭을 넘으면 칸을 줄인다. 바닥의 y를 돌려준다 */
function counter(ctx: Ctx, value: number, unit: string, x: number, y: number, px: number, maxWidth: number, color: string): number {
  const text = num(value);
  const unitSize = (cell: number) => Math.max(Math.round(cell * 3.4), 34);
  while (px > 4 && pixelCells(text) * px + unitSize(px) * 1.4 > maxWidth) px -= 1;
  const width = pixelText(ctx, text, x, y, px, color);
  const bottom = y + GLYPH_ROWS * px;
  ctx.textBaseline = 'alphabetic';
  line(ctx, unit, x + width + px * 1.6, bottom - 2, { size: unitSize(px), weight: 700 });
  ctx.textBaseline = 'top';
  return bottom;
}

/** 네모를 꽉 채우게 표지를 그린다. 세로가 남으면 얼굴이 있을 위쪽을 남긴다 */
function fillCover(ctx: Ctx, coverOf: CoverOf, plot: PlotRef, x: number, y: number, w: number, h: number) {
  const cover = coverOf(plot);
  const isImage = cover instanceof HTMLImageElement;
  const [cw, ch] = isImage ? [cover.naturalWidth, cover.naturalHeight] : [cover.width, cover.height];
  const scale = Math.max(w / cw, h / ch);
  const [sw, sh] = [w / scale, h / scale];
  ctx.imageSmoothingEnabled = isImage;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cover, (cw - sw) / 2, (ch - sh) * (isImage ? 0.2 : 0.6), sw, sh, x, y, w, h);
}

function coverTile(ctx: Ctx, coverOf: CoverOf, plot: PlotRef, x: number, y: number, w: number, h: number, border = EDGE) {
  panel(ctx, x, y, w, h, HOLE, border, 6);
  ctx.save();
  steppedPath(ctx, x + 6, y + 6, w - 12, h - 12, 6);
  ctx.clip();
  fillCover(ctx, coverOf, plot, x + 6, y + 6, w - 12, h - 12);
  ctx.restore();
}

function emptyTile(ctx: Ctx, x: number, y: number, w: number, h: number) {
  panel(ctx, x, y, w, h, 'rgba(17, 14, 29, 1)', HOLE, 6);
}

function frame(ctx: Ctx, recap: Recap, index: number, coverOf: CoverOf) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 1위 플롯의 표지를 흐리게 깔아, 사람마다 배경색이 달라진다
  if (recap.hero) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.filter = 'blur(60px) saturate(1.3)';
    fillCover(ctx, coverOf, recap.hero, -120, -120, WIDTH + 240, HEIGHT + 240);
    ctx.restore();
    const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    shade.addColorStop(0, 'rgba(17, 14, 29, 0.35)');
    shade.addColorStop(1, 'rgba(17, 14, 29, 0.85)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  ctx.textBaseline = 'top';
  flag(ctx, PAD, PAD, 6, SAVE);
  pixelText(ctx, `CHECKPOINT ${recap.year}`, PAD + 54, PAD, 6, WHITE);
  const page = `${index + 1}/${recap.cards.length}`;
  pixelText(ctx, page, WIDTH - PAD - pixelCells(page) * 6, PAD, 6, SOFT);
  line(ctx, '제타 연말 결산 · 비공식 팬 확장', PAD, HEIGHT - PAD - 30, { size: 30, color: FAINT });
}

const TITLE_Y = 210;
const title = (ctx: Ctx, text: string) => paragraph(ctx, text, PAD, TITLE_Y, INNER, { size: 74, weight: 800, lineHeight: 1.22 });

/** 한 칸에 몇 턴을 담아야 칸 안에 다 들어가는가. 읽기 쉬운 수(1, 2, 5, 10, 20 …)만 쓴다 */
export function blockUnit(turns: number, blocks: number): number {
  for (let base = 1; ; base *= 10) for (const step of [1, 2, 5]) if (Math.ceil(turns / (base * step)) <= blocks) return base * step;
}

export function drawCard(ctx: Ctx, recap: Recap, index: number, coverOf: CoverOf): void {
  const card = recap.cards[index];
  // 해가 바뀐 뒤(1월)에 보면 "올해"가 아니다
  const when = recap.past ? `${recap.year}년` : '올해';

  ctx.save();
  frame(ctx, recap, index, coverOf);
  draw(ctx, card, recap, when, coverOf);
  ctx.restore();
}

function draw(ctx: Ctx, card: Card, recap: Recap, when: string, coverOf: CoverOf) {
  switch (card.kind) {
    case 'plot-count': {
      const y = title(ctx, `${when} 내가 즐긴 플롯`);
      const bottom = counter(ctx, card.plots, '개', PAD, y + 36, 34, INNER, SAVE);
      const after = paragraph(ctx, '한 번 이상 말을 건 이야기들', PAD, bottom + 40, INNER, { size: 42, color: SOFT });

      const [cols, gap] = [4, 20];
      const w = (INNER - gap * (cols - 1)) / cols;
      const h = 290;
      const gridY = Math.max(after + 40, HEIGHT - PAD - 90 - (h * 3 + gap * 2));
      const rest = card.plots - card.covers.length;
      for (let i = 0; i < COVER_PLOTS; i++) {
        const [x, ty] = [PAD + (i % cols) * (w + gap), gridY + Math.floor(i / cols) * (h + gap)];
        const plot = card.covers[i];
        if (!plot) emptyTile(ctx, x, ty, w, h);
        else if (i === COVER_PLOTS - 1 && rest > 0) {
          // 마지막 칸은 표지 대신 "나머지 몇 개"
          panel(ctx, x, ty, w, h, PANEL, EDGE, 6);
          const more = `+${num(rest + 1)}`;
          const px = Math.min(10, Math.floor((w - 40) / pixelCells(more)));
          pixelText(ctx, more, x + (w - pixelCells(more) * px) / 2, ty + (h - GLYPH_ROWS * px) / 2, px, WHITE);
        } else coverTile(ctx, coverOf, plot, x, ty, w, h);
      }
      break;
    }

    case 'top-plots': {
      const top = title(ctx, `${when} 가장 길게 이어 온 이야기`) + 44;
      const gap = 32;
      const h = Math.floor((HEIGHT - PAD - 80 - top - gap * 2) / 3);
      for (let i = 0; i < 3; i++) {
        const y = top + i * (h + gap);
        const item = card.items[i];
        if (!item) {
          panel(ctx, PAD, y, INNER, h, INK, HOLE);
          const label = 'EMPTY SLOT';
          pixelText(ctx, label, PAD + (INNER - pixelCells(label) * 7) / 2, y + (h - 49) / 2, 7, EDGE);
          continue;
        }
        const first = i === 0;
        panel(ctx, PAD, y, INNER, h, PANEL, first ? SAVE : EDGE);
        const ch = h - 56;
        const cw = Math.round(ch * 0.76);
        coverTile(ctx, coverOf, item, PAD + 28, y + 28, cw, ch);
        const x = PAD + 28 + cw + 40;
        const width = PAD + INNER - 36 - x;
        pixelText(ctx, `SLOT ${i + 1}`, x, y + 40, 6, first ? SAVE : FAINT);
        paragraph(ctx, item.name, x, y + 112, width, { size: 48, weight: 700, maxLines: 3, lineHeight: 1.24 });
        counter(ctx, item.turns, '턴', x, y + h - 44 - 63, 9, width, first ? SAVE : WHITE);
      }
      break;
    }

    case 'total-turns': {
      // 목록에는 플롯마다 지금 대화방 하나만 나온다. 보관한 대화는 못 세므로 "보낸 메시지 전부"라고 말하지 않는다
      const y = title(ctx, `지금 대화방에 남은 ${when}의 메시지`);
      const bottom = counter(ctx, card.turns, '턴', PAD, y + 40, 34, INNER, SAVE);
      const perDay = card.perDay.toLocaleString('ko-KR', { maximumFractionDigits: card.perDay < 10 ? 1 : 0 });
      const after = paragraph(ctx, `하루 평균 ${perDay}턴`, PAD, bottom + 50, INNER, { size: 56, weight: 700 });

      const noteY = HEIGHT - PAD - 30 - 170;
      const top = after + 40;
      panel(ctx, PAD, top, INNER, noteY - 40 - top, PANEL, EDGE);
      const [cell, gap] = [28, 8];
      const cols = Math.floor((INNER - 80 + gap) / (cell + gap));
      const rows = Math.floor((noteY - 40 - top - 150 + gap) / (cell + gap));
      const unit = blockUnit(card.turns, cols * rows);
      pixelText(ctx, 'PLAY LOG', PAD + 40, top + 40, 6, SOFT);
      line(ctx, `한 칸 = ${num(unit)}턴`, PAD + INNER - 40, top + 42, { size: 34, color: SOFT, align: 'right' });
      const filled = Math.ceil(card.turns / unit);
      const left = PAD + (INNER - (cols * (cell + gap) - gap)) / 2;
      for (let i = 0; i < cols * rows; i++) {
        ctx.fillStyle = i < filled ? SAVE : HOLE;
        ctx.fillRect(left + (i % cols) * (cell + gap), top + 112 + Math.floor(i / cols) * (cell + gap), cell, cell);
      }
      paragraph(ctx, '내가 보낸 메시지 하나가 한 턴이에요. 새로하기로 보관한 대화는 빠져 있어요', PAD, noteY, INNER, { size: 38, color: SOFT });
      break;
    }

    case 'tags': {
      let y = title(ctx, `${when} 내 취향 태그`);
      y = paragraph(ctx, `길게 이어 온 플롯 ${num(card.basis)}개의 태그예요. 한 칸이 플롯 하나`, PAD, y + 20, INNER, { size: 38, color: SOFT }) + 50;
      const gap = 24;
      const h = Math.min(250, Math.floor((HEIGHT - PAD - 80 - y - gap * 4) / 5));
      card.items.forEach((item, i) => {
        const first = i === 0;
        panel(ctx, PAD, y, INNER, h, PANEL, first ? SAVE : EDGE);
        const count = `플롯 ${num(item.plots)}개`;
        setFont(ctx, 600, 38);
        const countWidth = ctx.measureText(count).width;
        paragraph(ctx, `#${item.tag}`, PAD + 44, y + 44, INNER - 88 - countWidth - 30, { size: 56, weight: 800, maxLines: 1 });
        line(ctx, count, PAD + INNER - 44, y + 58, { size: 38, weight: 600, color: first ? SAVE : SOFT, align: 'right' });
        const space = card.basis > 15 ? 6 : 10;
        const w = (INNER - 88 - space * (card.basis - 1)) / card.basis;
        for (let s = 0; s < card.basis; s++) {
          ctx.fillStyle = s < item.plots ? SAVE : HOLE;
          ctx.fillRect(PAD + 44 + s * (w + space), y + h - 44 - 44, w, 44);
        }
        y += h + gap;
      });
      break;
    }

    case 'summary': {
      // 인스타 스토리는 위아래 250px쯤이 앱 버튼에 가려진다. 알맹이는 그 안쪽에 둔다
      const y = paragraph(ctx, `나의 ${recap.year} 제타`, PAD, 250, INNER, { size: 80, weight: 800 }) + 24;
      const gap = 24;

      const coverH = 350;
      const coverW = (INNER - gap * 2) / 3;
      for (let i = 0; i < 3; i++) {
        const x = PAD + i * (coverW + gap);
        if (card.covers[i]) coverTile(ctx, coverOf, card.covers[i], x, y, coverW, coverH, i === 0 ? SAVE : EDGE);
        else emptyTile(ctx, x, y, coverW, coverH);
      }

      const statY = y + coverH + gap;
      const statH = 220;
      const half = (INNER - gap) / 2;
      const stats: [string, number, string][] = [
        ['즐긴 플롯', card.plots, '개'],
        ['대화방에 남은 턴', card.turns, '턴'],
      ];
      stats.forEach(([label, value, unit], i) => {
        const x = PAD + i * (half + gap);
        panel(ctx, x, statY, half, statH, PANEL, EDGE);
        line(ctx, label, x + 40, statY + 36, { size: 36, weight: 600, color: SOFT });
        counter(ctx, value, unit, x + 40, statY + 100, 12, half - 80, SAVE);
      });

      let next = statY + statH + gap;
      if (card.tags.length > 0) {
        const tagH = 200;
        panel(ctx, PAD, next, INNER, tagH, PANEL, EDGE);
        line(ctx, `${when} 내 취향`, PAD + 40, next + 36, { size: 36, weight: 600, color: SOFT });
        paragraph(ctx, card.tags.map((tag) => `#${tag}`).join('  '), PAD + 40, next + 98, INNER - 80, { size: 52, weight: 800, maxLines: 1 });
        next += tagH + gap;
      }

      const titleH = 250;
      panel(ctx, PAD, next, INNER, titleH, '#2b2348', SAVE);
      line(ctx, '획득한 칭호', PAD + 40, next + 36, { size: 36, weight: 600, color: SAVE });
      line(ctx, card.title.name, PAD + 40, next + 90, { size: 66, weight: 800 });
      line(ctx, card.title.reason, PAD + 40, next + 178, { size: 36, color: SOFT });
      break;
    }

    case 'next-year': {
      const y = title(ctx, recap.past ? '올해도 이어 갈 이야기' : '내년에도 이어 갈 이야기');
      pixelText(ctx, 'CONTINUE?', PAD, y + 36, 16, SAVE);
      const top = y + 36 + GLYPH_ROWS * 16 + 60;
      const [h, gap] = [340, 28];
      card.items.forEach((item, i) => {
        const rowY = top + i * (h + gap);
        const first = i === 0;
        // 고른 줄만 패널을 띄우고 나머지는 어둡게 둬서, 메뉴에서 고르는 화면처럼 보이게 한다
        panel(ctx, PAD, rowY, INNER, h, first ? '#2b2348' : PANEL, first ? SAVE : HOLE);
        if (first) cursor(ctx, PAD + 40, rowY + h / 2 - 28, 8, SAVE);
        const size = h - 64;
        coverTile(ctx, coverOf, item, PAD + 104, rowY + 32, size, size, first ? SAVE : EDGE);
        const x = PAD + 104 + size + 40;
        setFont(ctx, 700, 50);
        const width = PAD + INNER - 40 - x;
        const lines = wrapText((s) => ctx.measureText(s).width, item.name, width, 3).length;
        paragraph(ctx, item.name, x, rowY + (h - lines * 62) / 2 + 4, width, { size: 50, weight: 700, maxLines: 3, lineHeight: 1.24, color: first ? WHITE : SOFT });
      });
      paragraph(ctx, '결산은 여기까지, 이야기는 계속', PAD, top + card.items.length * (h + gap) + 16, INNER, { size: 40, color: SOFT });
      break;
    }

    case 'empty': {
      const label = 'EMPTY SLOT';
      panel(ctx, PAD, 640, INNER, 300, PANEL, EDGE);
      pixelText(ctx, label, PAD + (INNER - pixelCells(label) * 12) / 2, 640 + (300 - 84) / 2, 12, FAINT);
      const y = paragraph(ctx, '아직 기록이 없어요', PAD, 1010, INNER, { size: 80, weight: 800 });
      paragraph(ctx, `${recap.year}년에 나눈 대화가 생기면 여기에 결산이 만들어져요`, PAD, y + 30, INNER, { size: 44, color: SOFT });
      break;
    }
  }
}

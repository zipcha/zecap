// 카드 한 장을 1080×1920 캔버스에 그린다. 콘셉트는 세이브 화면 하나다:
// 플롯 = 세이브 슬롯, 표지 = 슬롯 그림, 칭호 = 보물 상자, 마지막 장 = CONTINUE?
// 화면에서는 시간(Moment)에 따라 조금씩 채워지고, 저장할 때는 늘 다 채워진 모습(DONE)을 그린다.
import { COVER_PLOTS, pickFirst } from '../shared/recap';
import type { Card, PlotRef, Recap } from '../shared/types';
import type { CoverOf } from './covers';
import { drawNight, sprite } from './night';
import { EDGE, EMBER, FAINT, HOLE, INK, PANEL, PANEL_LIT, SAVE, SNOW, SOFT, WHITE } from './palette';
import { cursor, flag, GLYPH_ROWS, panel as plainPanel, pixelCells, pixelText, steppedPath } from './pixel';
import { backdropOf, confetti, fillCover, garland, hearthLight, HEIGHT, snowfall, snowyPanel as panel, WIDTH } from './stage';
import { wrapText } from './wrap';

const PAD = 80;
const INNER = WIDTH - PAD * 2;
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";

type Ctx = CanvasRenderingContext2D;

/** t = 카드가 열린 뒤 흐른 시간(ms), tick = 눈과 불빛의 박자, live = 화면에서 보는 중(저장용이 아님), pick = 직접 고른 플롯 ID */
export type Moment = { t: number; tick: number; live: boolean; pick: string | null };
export const DONE: Moment = { t: Infinity, tick: 40, live: false, pick: null };

const SLOT_AT = [2300, 1400, 500]; // 3위부터 열고 1위를 마지막에
const TAG_STEP = 380;

/** 카드가 다 채워질 때까지 걸리는 시간 */
export function revealMs(card: Card): number {
  switch (card.kind) {
    case 'plot-count':
      return 3000;
    case 'top-plots':
      return 3400;
    case 'total-turns':
      return 3900;
    case 'tags':
      return 1900 + (card.items.length - 1) * TAG_STEP;
    case 'pick':
      return 600;
    case 'summary':
      return 2800;
    case 'next-year':
      return 2100;
    case 'empty':
      return 0;
  }
}

/** start에 시작해 ms 동안 0 → 1 */
export const part = (t: number, start: number, ms: number) => (t === Infinity ? 1 : Math.min(Math.max((t - start) / ms, 0), 1));
const easeOut = (p: number) => 1 - (1 - p) ** 3;

const num = (value: number) => value.toLocaleString('ko-KR');

function faded(ctx: Ctx, alpha: number, work: () => void) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  work();
  ctx.restore();
}

function setFont(ctx: Ctx, weight: number, size: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

type Style = { size: number; weight?: number; color?: string; align?: CanvasTextAlign };

function line(ctx: Ctx, text: string, x: number, y: number, { size, weight = 500, color = WHITE, align = 'left' }: Style) {
  setFont(ctx, weight, size);
  ctx.textAlign = align;
  // 글자 뒤의 눈송이가 획처럼 보이지 않게 어두운 테두리를 두른다
  ctx.strokeStyle = 'rgba(32, 19, 32, 0.7)';
  ctx.lineWidth = Math.max(10, size * 0.2);
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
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

/**
 * 도트 숫자와 그 옆의 한글 단위. 폭을 넘으면 칸을 줄인다. 바닥의 y를 돌려준다.
 * p가 1보다 작으면 올라가는 중인 숫자를 그린다. 크기와 단위 자리는 마지막 숫자에 맞춰 흔들리지 않는다.
 */
function counter(ctx: Ctx, value: number, unit: string, x: number, y: number, px: number, maxWidth: number, color: string, p = 1): number {
  const text = num(value);
  const unitSize = (cell: number) => Math.max(Math.round(cell * 3.4), 34);
  while (px > 4 && pixelCells(text) * px + unitSize(px) * 1.4 > maxWidth) px -= 1;
  const bottom = y + GLYPH_ROWS * px;
  if (p > 0) {
    pixelText(ctx, num(Math.round(value * easeOut(p))), x, y, px, color);
    ctx.textBaseline = 'alphabetic';
    line(ctx, unit, x + pixelCells(text) * px + px * 1.6, bottom - 2, { size: unitSize(px), weight: 700 });
    ctx.textBaseline = 'top';
  }
  return bottom;
}

/** light: 0 = 불 꺼진 창, 1 = 켜진 창 */
function coverTile(ctx: Ctx, coverOf: CoverOf, plot: PlotRef, x: number, y: number, w: number, h: number, border = EDGE, light = 1) {
  plainPanel(ctx, x, y, w, h, HOLE, border, 6);
  ctx.save();
  steppedPath(ctx, x + 6, y + 6, w - 12, h - 12, 6);
  ctx.clip();
  fillCover(ctx, coverOf(plot), x + 6, y + 6, w - 12, h - 12);
  if (light < 1) {
    ctx.fillStyle = `rgba(26, 16, 24, ${0.82 * (1 - light)})`;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

const BADGE_H = 130;

/** 카드마다 하나씩 주는 칭호. 마지막에 상자에서 하나로 합쳐진다. p = 새겨진 정도 */
function badge(ctx: Ctx, y: number, name: string, step: number, total: number, p: number) {
  if (p <= 0) return plainPanel(ctx, PAD, y, INNER, BADGE_H, INK, HOLE);
  panel(ctx, PAD, y, INNER, BADGE_H, PANEL_LIT, SAVE);
  line(ctx, '칭호 획득', PAD + 40, y + 22, { size: 28, weight: 700, color: SAVE });
  const count = `${step}/${total}`;
  pixelText(ctx, count, PAD + INNER - 40 - pixelCells(count) * 7, y + 42, 7, SAVE);
  faded(ctx, p, () => {
    const grow = 1 + (1 - p) * 0.4;
    ctx.translate(PAD + 40, y + 58);
    ctx.scale(grow, grow);
    paragraph(ctx, name, 0, 0, INNER - 80 - pixelCells(count) * 7 - 40, { size: 48, weight: 800, maxLines: 1 });
  });
}

function emptyTile(ctx: Ctx, x: number, y: number, w: number, h: number) {
  plainPanel(ctx, x, y, w, h, INK, HOLE, 6);
}

function frame(ctx: Ctx, recap: Recap, index: number, coverOf: CoverOf, { tick }: Moment) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (recap.hero) {
    // 1위 플롯의 표지를 흐리게 깔아, 사람마다 배경색이 달라진다
    ctx.globalAlpha = 0.5;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(backdropOf(coverOf(recap.hero)), 0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    shade.addColorStop(0, 'rgba(26, 16, 24, 0.45)');
    shade.addColorStop(1, 'rgba(26, 16, 24, 0.8)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  hearthLight(ctx, tick);
  snowfall(ctx, tick, 'card', 60);
  garland(ctx, tick);

  ctx.textBaseline = 'top';
  flag(ctx, PAD, 104, 6, EMBER);
  pixelText(ctx, `CHECKPOINT ${recap.year}`, PAD + 54, 104, 6, WHITE);
  const page = `${index + 1}/${recap.cards.length}`;
  pixelText(ctx, page, WIDTH - PAD - pixelCells(page) * 6, 104, 6, SOFT);
  line(ctx, '제타 연말 결산 · 비공식 팬 확장', PAD, HEIGHT - 112, { size: 30, color: FAINT });
}

const TITLE_Y = 216;
const title = (ctx: Ctx, text: string) => paragraph(ctx, text, PAD, TITLE_Y, INNER, { size: 74, weight: 800, lineHeight: 1.22 });

/** 한 칸에 몇 턴을 담아야 칸 안에 다 들어가는가. 읽기 쉬운 수(1, 2, 5, 10, 20 …)만 쓴다 */
export function blockUnit(turns: number, blocks: number): number {
  for (let base = 1; ; base *= 10) for (const step of [1, 2, 5]) if (Math.ceil(turns / (base * step)) <= blocks) return base * step;
}

export function drawCard(ctx: Ctx, recap: Recap, index: number, coverOf: CoverOf, moment: Moment = DONE): void {
  const card = recap.cards[index];
  // 해가 바뀐 뒤(1월)에 보면 "올해"가 아니다
  const when = recap.past ? `${recap.year}년` : '올해';

  ctx.save();
  frame(ctx, recap, index, coverOf, moment);
  draw(ctx, card, recap, when, coverOf, moment);
  ctx.restore();
}

function draw(ctx: Ctx, card: Card, recap: Recap, when: string, coverOf: CoverOf, { t, tick, live, pick }: Moment) {
  switch (card.kind) {
    case 'plot-count': {
      const y = title(ctx, `${when} 내가 즐긴 플롯`);
      const bottom = counter(ctx, card.plots, '개', PAD, y + 36, 34, INNER, SAVE, part(t, 500, 1500));
      faded(ctx, part(t, 1800, 300), () => paragraph(ctx, '한 번 이상 말을 건 이야기들', PAD, bottom + 26, INNER, { size: 40, color: SOFT }));

      const [cols, gap] = [4, 20];
      const w = (INNER - gap * (cols - 1)) / cols;
      const h = 290;
      const gridY = HEIGHT - PAD - 80 - (h * 3 + gap * 2);
      badge(ctx, gridY - BADGE_H - 34, card.title, 1, recap.titles, part(t, 2400, 180));
      const rest = card.plots - card.covers.length;
      for (let i = 0; i < COVER_PLOTS; i++) {
        const [x, ty] = [PAD + (i % cols) * (w + gap), gridY + Math.floor(i / cols) * (h + gap)];
        const plot = card.covers[i];
        const opened = t - (500 + i * 120);
        if (!plot || opened < 0) emptyTile(ctx, x, ty, w, h);
        else if (i === COVER_PLOTS - 1 && rest > 0) {
          // 마지막 칸은 표지 대신 "나머지 몇 개"
          plainPanel(ctx, x, ty, w, h, PANEL, EDGE, 6);
          const more = `+${num(rest + 1)}`;
          const px = Math.min(10, Math.floor((w - 40) / pixelCells(more)));
          pixelText(ctx, more, x + (w - pixelCells(more) * px) / 2, ty + (h - GLYPH_ROWS * px) / 2, px, WHITE);
        } else coverTile(ctx, coverOf, plot, x, ty, w, h, opened < 260 ? SAVE : EDGE, part(opened, 0, 260));
      }
      break;
    }

    case 'top-plots': {
      const top = title(ctx, `${when} 가장 길게 이어 온 이야기`) + 44;
      const gap = 36;
      const h = Math.floor((HEIGHT - PAD - 70 - top - gap * 2) / 3);
      for (let i = 0; i < 3; i++) {
        const y = top + i * (h + gap);
        const item = card.items[i];
        const opened = t - SLOT_AT[i];
        if (!item || opened < 0) {
          panel(ctx, PAD, y, INNER, h, INK, HOLE);
          const label = item ? `SLOT ${i + 1}` : 'EMPTY SLOT';
          pixelText(ctx, label, PAD + (INNER - pixelCells(label) * 7) / 2, y + (h - 49) / 2, 7, EDGE);
          continue;
        }
        const first = i === 0;
        panel(ctx, PAD, y, INNER, h, PANEL, first || opened < 300 ? SAVE : EDGE);
        const ch = h - 56;
        const cw = Math.round(ch * 0.76);
        coverTile(ctx, coverOf, item, PAD + 28, y + 28, cw, ch, EDGE, part(opened, 0, 400));
        const x = PAD + 28 + cw + 40;
        const width = PAD + INNER - 36 - x;
        pixelText(ctx, `SLOT ${i + 1}`, x, y + 40, 6, first ? SAVE : FAINT);
        faded(ctx, part(opened, 150, 250), () => paragraph(ctx, item.name, x, y + 112, width, { size: 48, weight: 700, maxLines: 3, lineHeight: 1.24 }));
        counter(ctx, item.turns, '턴', x, y + h - 44 - 63, 9, width, first ? SAVE : WHITE, part(opened, 250, 700));
      }
      break;
    }

    case 'total-turns': {
      // 목록에는 플롯마다 지금 대화방 하나만 나온다. 보관한 대화는 못 세므로 "보낸 메시지 전부"라고 말하지 않는다
      const y = title(ctx, `지금 대화방에 남은 ${when}의 메시지`);
      const p = part(t, 500, 2000);
      const bottom = counter(ctx, card.turns, '턴', PAD, y + 40, 34, INNER, SAVE, p);
      const perDay = card.perDay.toLocaleString('ko-KR', { maximumFractionDigits: card.perDay < 10 ? 1 : 0 });
      faded(ctx, part(t, 2500, 400), () => paragraph(ctx, `하루 평균 ${perDay}턴`, PAD, bottom + 50, INNER, { size: 56, weight: 700 }));

      // 총 턴 수에서 가장 긴 이야기로 이어 준다. 이름이 길면 줄인다
      faded(ctx, part(t, 2800, 400), () => {
        const [before, after] = [`그중 ${num(card.longest.turns)}턴은 〈`, '〉에서'];
        setFont(ctx, 500, 42);
        const room = INNER - ctx.measureText(before + after).width;
        const name = wrapText((s) => ctx.measureText(s).width, card.longest.name, room, 1)[0] ?? '';
        line(ctx, before + name + after, PAD, bottom + 132, { size: 42, color: SOFT });
      });

      const noteY = HEIGHT - PAD - 30 - 150;
      const top = bottom + 216;
      const panelH = noteY - 34 - BADGE_H - 30 - top;
      panel(ctx, PAD, top, INNER, panelH, PANEL, EDGE);
      badge(ctx, top + panelH + 30, card.title, 2, recap.titles, part(t, 3300, 180));
      const [cell, gap] = [28, 8];
      const cols = Math.floor((INNER - 80 + gap) / (cell + gap));
      const rows = Math.floor((panelH - 150 + gap) / (cell + gap));
      const unit = blockUnit(card.turns, cols * rows);
      pixelText(ctx, 'PLAY LOG', PAD + 40, top + 40, 6, SOFT);
      line(ctx, `한 칸 = ${num(unit)}턴`, PAD + INNER - 40, top + 42, { size: 34, color: SOFT, align: 'right' });
      const filled = Math.ceil(Math.ceil(card.turns / unit) * easeOut(p));
      const left = PAD + (INNER - (cols * (cell + gap) - gap)) / 2;
      for (let i = 0; i < cols * rows; i++) {
        ctx.fillStyle = i >= filled ? HOLE : p < 1 && i > filled - 6 ? WHITE : SAVE;
        ctx.fillRect(left + (i % cols) * (cell + gap), top + 112 + Math.floor(i / cols) * (cell + gap), cell, cell);
      }
      paragraph(ctx, '내가 보낸 메시지 하나가 한 턴이에요. 새로하기로 보관한 대화는 빠져 있어요', PAD, noteY, INNER, { size: 36, color: SOFT });
      break;
    }

    case 'tags': {
      let y = title(ctx, `${when} 내 취향 태그`);
      y = paragraph(ctx, `길게 이어 온 플롯 ${num(card.basis)}개의 태그예요. 한 칸이 플롯 하나`, PAD, y + 20, INNER, { size: 38, color: SOFT }) + 46;
      const gap = 26;
      const h = Math.floor((HEIGHT - PAD - 70 - BADGE_H - y - gap * 5) / 5);
      card.items.forEach((item, i) => {
        const opened = t - (500 + i * TAG_STEP);
        const first = i === 0;
        panel(ctx, PAD, y, INNER, h, PANEL, first && opened >= 0 ? SAVE : EDGE);
        faded(ctx, part(opened, 0, 200), () => {
          const count = `플롯 ${num(item.plots)}개`;
          setFont(ctx, 600, 38);
          const countWidth = ctx.measureText(count).width;
          paragraph(ctx, `#${item.tag}`, PAD + 44, y + 30, INNER - 88 - countWidth - 30, { size: 52, weight: 800, maxLines: 1 });
          line(ctx, count, PAD + INNER - 44, y + 40, { size: 38, weight: 600, color: first ? SAVE : SOFT, align: 'right' });
        });
        const space = card.basis > 15 ? 6 : 10;
        const w = (INNER - 88 - space * (card.basis - 1)) / card.basis;
        const filled = Math.round(item.plots * part(opened, 100, 450));
        for (let s = 0; s < card.basis; s++) {
          ctx.fillStyle = s < filled ? SAVE : HOLE;
          ctx.fillRect(PAD + 44 + s * (w + space), y + h - 34 - 40, w, 40);
        }
        y += h + gap;
      });
      badge(ctx, HEIGHT - PAD - 70 - BADGE_H, card.title, 3, recap.titles, part(t, 1250 + (card.items.length - 1) * TAG_STEP, 180));
      break;
    }

    case 'pick': {
      title(ctx, '내가 뽑는 올해의 플롯');
      paragraph(ctx, '턴 수와 상관없이, 마음에 가장 남은 이야기는?', PAD, TITLE_Y + 112, INNER, { size: 42, color: SOFT });
      card.items.forEach((item, i) => {
        const y = pickRowY(i);
        const mine = item.plotId === pick;
        const light = mine || !pick ? 1 : 0.35;
        panel(ctx, PAD, y, INNER, PICK_H, mine ? PANEL_LIT : PANEL, mine ? SAVE : EDGE);
        const size = PICK_H - 64;
        coverTile(ctx, coverOf, item, PAD + 32, y + 32, size, size, mine ? SAVE : EDGE, light);
        const x = PAD + 32 + size + 44;
        const width = PAD + INNER - 40 - x;
        if (mine) pixelText(ctx, 'MY PICK', x, y + 44, 7, SAVE);
        faded(ctx, 0.4 + 0.6 * light, () => paragraph(ctx, item.name, x, y + (mine ? 118 : 76), width, { size: 50, weight: 700, maxLines: 3, lineHeight: 1.24 }));
      });
      if (live) {
        const guide = pick ? '좋은 선택이에요. 이제 상자를 열러 가요 →' : '하나를 눌러 골라 주세요';
        line(ctx, guide, WIDTH / 2, pickRowY(card.items.length) + 10, { size: 42, weight: 700, color: SAVE, align: 'center' });
      }
      break;
    }

    case 'summary': {
      // 인스타 스토리는 위아래 250px쯤이 앱 버튼에 가려진다. 알맹이는 그 안쪽에 둔다
      const y = paragraph(ctx, `나의 ${recap.year} 제타`, PAD, 250, INNER, { size: 80, weight: 800 }) + 24;
      const gap = 28;

      const covers = pickFirst(card.covers, pick);
      const coverH = 350;
      const coverW = (INNER - gap * 2) / 3;
      for (let i = 0; i < 3; i++) {
        const x = PAD + i * (coverW + gap);
        if (covers[i]) coverTile(ctx, coverOf, covers[i], x, y, coverW, coverH, i === 0 ? SAVE : EDGE);
        else emptyTile(ctx, x, y, coverW, coverH);
      }
      if (pick && covers[0]?.plotId === pick) {
        plainPanel(ctx, PAD + 18, y + coverH - 72, pixelCells('MY PICK') * 5 + 40, 60, INK, SAVE, 5);
        pixelText(ctx, 'MY PICK', PAD + 38, y + coverH - 59, 5, SAVE);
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

      // 칭호는 카드가 뒤집힌 뒤 한 박자 늦게 새겨진다
      panel(ctx, PAD, next, INNER, 300, PANEL_LIT, SAVE);
      line(ctx, '올해의 칭호', PAD + 40, next + 34, { size: 36, weight: 600, color: SAVE });
      const stamped = part(t, 700, 180);
      faded(ctx, stamped, () => {
        const grow = 1 + (1 - stamped) * 0.5;
        ctx.translate(PAD + 40, next + 88);
        ctx.scale(grow, grow);
        // 한 줄이면 크게, 길면 두 줄로
        setFont(ctx, 800, 62);
        if (ctx.measureText(card.title.name).width <= INNER - 80) line(ctx, card.title.name, 0, 26, { size: 62, weight: 800 });
        else paragraph(ctx, card.title.name, 0, 0, INNER - 80, { size: 54, weight: 800, maxLines: 2, lineHeight: 1.22 });
      });
      faded(ctx, part(t, 1000, 300), () => line(ctx, card.title.reason, PAD + 40, next + 234, { size: 34, color: SOFT }));
      if (live) confetti(ctx, t - 700);
      break;
    }

    case 'next-year': {
      title(ctx, recap.past ? '올해도 이어 갈 이야기' : '내년에도 이어 갈 이야기');
      pixelText(ctx, 'CONTINUE?', PAD, nextRowY(0) - 56 - GLYPH_ROWS * 16, 16, SAVE);
      const h = NEXT_H;
      pickFirst(card.items, pick).forEach((item, i) => {
        const rowY = nextRowY(i);
        const first = i === 0;
        // 창문에 불이 켜지듯 한 줄씩 밝아진다. 고른 줄만 밝은 패널로 띄운다
        const light = part(t, 500 + i * 450, 500);
        panel(ctx, PAD, rowY, INNER, h, first && light > 0 ? PANEL_LIT : PANEL, first && light > 0 ? SAVE : HOLE);
        if (first && light === 1 && (!live || tick % 8 < 6)) cursor(ctx, PAD + 40, rowY + h / 2 - 28, 8, SAVE);
        const size = h - 64;
        coverTile(ctx, coverOf, item, PAD + 104, rowY + 32, size, size, light > 0 ? SAVE : EDGE, light);
        const x = PAD + 104 + size + 40;
        setFont(ctx, 700, 50);
        const width = PAD + INNER - 40 - x;
        const lines = wrapText((s) => ctx.measureText(s).width, item.name, width, 3).length;
        faded(ctx, 0.25 + 0.75 * light, () =>
          paragraph(ctx, item.name, x, rowY + (h - lines * 62) / 2 + 4, width, { size: 50, weight: 700, maxLines: 3, lineHeight: 1.24, color: first ? WHITE : SOFT }),
        );
      });
      faded(ctx, part(t, 1700, 400), () => {
        const below = paragraph(ctx, '결산은 여기까지, 이야기는 계속. 따뜻한 연말 보내요', PAD, nextRowY(card.items.length) + 6, INNER, { size: 38, color: SOFT });
        if (live) line(ctx, '이야기를 누르면 그 플롯으로 돌아가요', WIDTH / 2, below + 34, { size: 42, weight: 700, color: SAVE, align: 'center' });
      });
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

const PICK_H = 350;
const pickRowY = (i: number) => 420 + i * (PICK_H + 34);
const NEXT_H = 336;
const nextRowY = (i: number) => 504 + i * (NEXT_H + 32);

/** 고르기 카드와 마지막 카드에서 i번째 줄이 있는 자리. 화면의 누를 곳을 같은 자리에 두려고 비율로 알려 준다 */
export function rowArea(kind: 'pick' | 'next-year', i: number): { left: number; top: number; width: number; height: number } {
  const [y, h] = kind === 'pick' ? [pickRowY(i), PICK_H] : [nextRowY(i), NEXT_H];
  return { left: PAD / WIDTH, top: y / HEIGHT, width: INNER / WIDTH, height: h / HEIGHT };
}

const centered = (ctx: Ctx, text: string, y: number, px: number, color: string) => pixelText(ctx, text, (WIDTH - pixelCells(text) * px) / 2, y, px, color);

/** 카드를 펼치기 전의 시작 화면 */
export function drawIntro(ctx: Ctx, recap: Recap, tick: number): void {
  ctx.save();
  ctx.save();
  ctx.scale(10, 10);
  drawNight(ctx, WIDTH / 10, HEIGHT / 10, tick, { x: 42, y: 8 });
  ctx.restore();
  ctx.textBaseline = 'top';
  centered(ctx, 'CHECKPOINT', 460, 15, WHITE);
  centered(ctx, String(recap.year), 594, 20, SAVE);
  line(ctx, '저장된 이야기를 찾았어요', WIDTH / 2, 782, { size: 60, weight: 800, align: 'center' });
  line(ctx, '올해는 어떤 이야기들이 남았을까요?', WIDTH / 2, 868, { size: 40, color: SOFT, align: 'center' });
  // 밝은 눈밭 위라서 어두운 테두리 없이 쓴다
  setFont(ctx, 600, 32);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a5750';
  ctx.fillText('비공식 팬 확장', WIDTH / 2, 1822);
  plainPanel(ctx, 200, 1660, WIDTH - 400, 130, INK, SAVE);
  if (tick % 10 < 7) centered(ctx, 'PRESS START', 1697, 8, SAVE);
  ctx.restore();
}

/** 1번 카드의 앞장: 숫자를 보여 주기 전에 먼저 묻는다 */
export function drawQuestion(ctx: Ctx, recap: Recap, index: number, coverOf: CoverOf, moment: Moment): void {
  ctx.save();
  frame(ctx, recap, index, coverOf, moment);
  const when = recap.past ? `${recap.year}년에` : '올해';
  line(ctx, `${when} 말을 건 이야기는`, WIDTH / 2, 440, { size: 72, weight: 800, align: 'center' });
  line(ctx, '모두 몇 개일까요?', WIDTH / 2, 536, { size: 72, weight: 800, align: 'center' });
  const bob = [0, 1, 2, 1][Math.floor(moment.tick / 3) % 4] * 6;
  const glow = ctx.createRadialGradient(WIDTH / 2, 980, 40, WIDTH / 2, 980, 460);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.4)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 500, WIDTH, 960);
  panel(ctx, WIDTH / 2 - 190, 760 + bob, 380, 440, PANEL, SAVE);
  centered(ctx, '?', 840 + bob, 40, SAVE);
  if (moment.tick % 10 < 7) line(ctx, '눌러서 확인하기', WIDTH / 2, 1330, { size: 46, weight: 700, color: SAVE, align: 'center' });
  ctx.restore();
}

const CHEST = [
  '..yyyyyyyyyyyyyyyy..',
  '.yrrrrrryyyyrrrrrry.',
  'yrrrrrrryyyyrrrrrrry',
  'yrRRRRRRyyyyRRRRRRry',
  'yrRRRRRRyyyyRRRRRRry',
  'yyyyyyyyyyyyyyyyyyyy',
  'yRRRRRRRywwyRRRRRRRy',
  'yrrrrrrrywkyrrrrrrry',
  'yrrrrrrryykyrrrrrrry',
  'yRRRRRRRyyyyRRRRRRRy',
  'yrrrrrrrrrrrrrrrrrry',
  'yRRRRRRRRRRRRRRRRRRy',
  'yyyyyyyyyyyyyyyyyyyy',
];
const FLAKE = ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'];

/** 요약 카드의 뒷면. 누르면 뒤집힌다 */
export function drawBack(ctx: Ctx, tick: number): void {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  hearthLight(ctx, tick);
  for (let r = 0; r < 12; r++) for (let c = 0; c < 8; c++) sprite(ctx, FLAKE, c * 160 + (r % 2) * 80 - 50, 60 + r * 160, { '#': 'rgba(255, 220, 190, 0.09)' }, 12);
  ctx.strokeStyle = SAVE;
  ctx.lineWidth = 12;
  steppedPath(ctx, 40, 40, WIDTH - 80, HEIGHT - 80, 24);
  ctx.stroke();

  const size = 28;
  const [x, y] = [(WIDTH - 20 * size) / 2, 700 + [0, 1, 2, 1][Math.floor(tick / 3) % 4] * 6];
  const glow = ctx.createRadialGradient(WIDTH / 2, y + 180, 40, WIDTH / 2, y + 180, 560);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sprite(ctx, CHEST, x, y, { y: SAVE, r: '#9a4a3a', R: '#7c372d', w: WHITE, k: INK }, size);
  // 뚜껑에 쌓인 눈
  ctx.fillStyle = SNOW;
  ctx.fillRect(x + size * 3, y - size, size * 7, size);
  ctx.fillRect(x + size * 2, y, size * 10, size);
  ctx.fillRect(x + size * 14, y, size * 3, size);
  snowfall(ctx, tick, 'back', 50);

  ctx.textBaseline = 'top';
  line(ctx, '모은 칭호가 하나로 합쳐졌어요', WIDTH / 2, 330, { size: 64, weight: 800, align: 'center' });
  if (tick % 10 < 7) line(ctx, '눌러서 뒤집어 보세요', WIDTH / 2, 1300, { size: 46, weight: 700, color: SAVE, align: 'center' });
  ctx.restore();
}

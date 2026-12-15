// 캔버스에는 줄바꿈이 없어서 직접 나눈다. 글자 폭을 재는 함수를 받아 브라우저 없이도 테스트한다.

export type Measure = (text: string) => number;

const ELLIPSIS = '…';

/**
 * 폭에 맞춰 줄을 나눈다. 띄어쓰기에서 먼저 끊고, 한 낱말이 폭보다 길면 글자 단위로 끊는다.
 * maxLines를 넘으면 마지막 줄 끝을 …로 줄인다.
 */
export function wrapText(measure: Measure, text: string, maxWidth: number, maxLines = Infinity): string[] {
  const lines: string[] = [];
  let line = '';

  const push = (next: string) => {
    lines.push(line);
    line = next;
  };

  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) push('');
    // 낱말 하나가 한 줄보다 길 때만 글자 단위로 나눈다
    for (const char of word) {
      if (line && measure(line + char) > maxWidth) push('');
      line += char;
    }
  }
  if (line) lines.push(line);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fitWithEllipsis(measure, kept[maxLines - 1], maxWidth);
  return kept;
}

function fitWithEllipsis(measure: Measure, line: string, maxWidth: number): string {
  const chars = [...line];
  while (chars.length > 0 && measure(chars.join('') + ELLIPSIS) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + ELLIPSIS;
}

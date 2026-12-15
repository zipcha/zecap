// 지금 보이는 카드를 PNG로 내려받거나 다른 곳으로 보낸다.
// X와 인스타그램은 웹에서 이미지를 바로 넘겨받지 않는다. 그래서 사람이 할 일(붙여넣기, 휴대폰에서 올리기)을 말해 준다.
import type { Recap } from '../shared/types';

export function fileName(year: number, index: number): string {
  return `zeta-recap-${year}-${index + 1}.png`;
}

export function pngOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/png'));
}

export async function savePng(canvas: HTMLCanvasElement, name: string): Promise<void> {
  const url = URL.createObjectURL(await pngOf(canvas));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // 내려받기가 시작된 뒤에 주소를 거둔다
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** X 작성 창에 채워 둘 글. 숫자와 칭호만 넣고 플롯 이름은 넣지 않는다 */
export function postText(recap: Recap): string {
  const summary = recap.cards.find((card) => card.kind === 'summary');
  if (summary?.kind !== 'summary') return `${recap.year}년 제타 연말 결산 #제타결산`;
  const num = (value: number) => value.toLocaleString('ko-KR');
  return `${recap.year}년 제타에서 플롯 ${num(summary.plots)}개를 즐기고 ${num(summary.turns)}턴을 이어 왔어요.\n칭호: ${summary.title.name}\n#제타결산`;
}

export function postUrl(recap: Recap): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(postText(recap))}`;
}

/** 이미지를 복사해 두고 X 작성 창을 연다. 복사가 안 되면 파일로 저장한다. 사용자에게 보여 줄 안내를 돌려준다 */
export async function shareToX(canvas: HTMLCanvasElement, recap: Recap, name: string): Promise<string> {
  let guide = '이미지를 복사해 뒀어요. X 작성 창에서 Ctrl+V를 누르면 붙어요.';
  try {
    // 새 탭이 열리면 이 화면이 초점을 잃어 복사가 막힌다. 그래서 복사를 먼저 끝낸다
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(canvas) })]);
  } catch {
    await savePng(canvas, name);
    guide = '이미지를 파일로 저장했어요. X 작성 창에 그 파일을 넣어 주세요.';
  }
  window.open(postUrl(recap), '_blank', 'noopener');
  return guide;
}

export async function saveForStory(canvas: HTMLCanvasElement, name: string): Promise<string> {
  await savePng(canvas, name);
  return '스토리 크기로 저장했어요. 카톡 나에게 보내기 등으로 휴대폰에 옮겨서 인스타 스토리에 올려 주세요.';
}

const fileOf = (blob: Blob, name: string) => new File([blob], name, { type: 'image/png' });

/** 컴퓨터의 공유 창에 이미지를 넘길 수 있는가 */
export function canSend(): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [fileOf(new Blob(['x'], { type: 'image/png' }), 'a.png')] });
}

export async function sendToApp(canvas: HTMLCanvasElement, name: string): Promise<string> {
  try {
    await navigator.share({ files: [fileOf(await pngOf(canvas), name)] });
    return '';
  } catch (error) {
    // 사용자가 공유 창을 닫은 것은 실패가 아니다
    return (error as Error).name === 'AbortError' ? '' : '공유 창을 열지 못했어요. 이미지로 저장해서 보내 주세요.';
  }
}

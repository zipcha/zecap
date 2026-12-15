// 제타 주소 규칙. 근거: docs/spike.md
const ORIGIN = 'https://zeta-ai.io';
const ROOM_PATH = /^\/[^/]+\/rooms\/([^/]+)\/?$/;

/** 대화방 주소면 roomId를, 아니면 null을 돌려준다 */
export function roomOfUrl(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  if (hostname !== 'zeta-ai.io') return null;
  return ROOM_PATH.exec(pathname)?.[1] ?? null;
}

/** 플롯 프로필 화면. 여기서 제타가 그 플롯의 활성 방으로 이어 준다 (보관된 방 주소로는 이어 갈 수 없다) */
export function plotUrl(plotId: string, locale = 'ko'): string {
  return `${ORIGIN}/${locale}/plots/${encodeURIComponent(plotId)}/profile`;
}

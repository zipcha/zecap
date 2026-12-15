// 제타 주소 규칙. 근거: docs/spike.md

/** 플롯 프로필 화면. 여기서 제타가 그 플롯의 활성 방으로 이어 준다 (보관된 방 주소로는 이어 갈 수 없다) */
export function plotUrl(plotId: string, locale = 'ko'): string {
  return `https://zeta-ai.io/${locale}/plots/${encodeURIComponent(plotId)}/profile`;
}

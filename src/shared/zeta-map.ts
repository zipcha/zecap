// 제타 규칙을 모은 곳. API 경로와 키 이름은 이 파일과 reduce.ts에만 둔다. 근거: docs/spike.md
// 제타가 바뀌어 수집이 깨지면 여기부터 본다.

export const ZETA_HOME = 'https://zeta-ai.io/ko';
export const ZETA_TABS = 'https://zeta-ai.io/*';
export const API_ORIGIN = 'https://api.zeta-ai.io';

/** 플롯 표지가 있는 서버. 누구나 읽을 수 있게 열려 있어(CORS) 캔버스에 그리고 PNG로 저장할 수 있다 */
const IMAGE_HOST = 'image.zeta-ai.io';
/** 카드에서 표지는 넓어도 320px쯤이다. 720으로 받으면 하나에 1.7MB인 것도 있다 */
const COVER_WIDTH = 360;

/** 제타 이미지 서버의 주소일 때만, 카드에 맞는 크기로 줄인 주소를 돌려준다 */
export function coverUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.hostname !== IMAGE_HOST) return null;
  url.searchParams.set('w', String(COVER_WIDTH));
  return url.href;
}

/** 로그인 토큰이 든 쿠키. 제타 페이지도 이 값을 Authorization 헤더로 보낸다 */
export const TOKEN_COOKIE = 'TOKEN';

/** 제타가 한 번에 주는 최대치 (목록은 50에서 잘렸다. 메시지는 200을 청하고 주는 만큼 받는다) */
const LIST_LIMIT = 50;
const MESSAGE_LIMIT = 200;

/** 경로에 끼워 넣어도 되는 ID인지. 다른 경로를 부르게 만드는 글자를 막는다 */
export const isId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
const isCursor = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_.:=+/-]{1,400}$/.test(value);

function withCursor(path: string, cursor: string | null): string | null {
  if (cursor === null) return path;
  return isCursor(cursor) ? `${path}&cursor=${encodeURIComponent(cursor)}` : null;
}

/**
 * 대화 목록. 마지막 대화가 최근인 방부터 온다.
 * 제타 화면은 VISUAL_NOVEL 방도 같이 청하지만, 그 방들은 아래 두 경로에서 404가 나와 셀 수 없다. 그래서 청하지 않는다.
 */
export function listPath(cursor: string | null): string | null {
  return withCursor(`/v2/rooms?limit=${LIST_LIMIT}&modes=STORY_CHAT&orderBy.property=LAST_MESSAGE_TIME&orderBy.direction=DESC`, cursor);
}

/** 방의 메시지. 최근 것부터 오고, cursor로 더 옛것을 받는다 */
export function messagesPath(roomId: string, cursor: string | null): string | null {
  return isId(roomId) ? withCursor(`/v1/rooms/${roomId}/messages?limit=${MESSAGE_LIMIT}`, cursor) : null;
}

/** 방 상세. 플롯의 해시태그가 여기에 있다 */
export function roomPath(roomId: string): string | null {
  return isId(roomId) ? `/v1/rooms/${roomId}` : null;
}

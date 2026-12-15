// 결산 화면이 청한 것을 제타 API에 GET으로 묻고, 숫자만 돌려준다.
// 원문이 실린 응답은 이 파일 밖으로 나가지 않는다. 저장하지도 기록하지도 않는다.
import type { Answer, Ask, Fail } from '../shared/protocol';
import { reduceList, reduceMessages, reduceTags } from '../shared/reduce';
import { API_ORIGIN, listPath, messagesPath, roomPath, TOKEN_COOKIE } from '../shared/zeta-map';

function token(): string | null {
  const found = document.cookie.split('; ').find((part) => part.startsWith(`${TOKEN_COOKIE}=`));
  return found ? found.slice(TOKEN_COOKIE.length + 1) : null;
}

/** 제타 페이지가 보내는 것과 같은 인증으로 GET 한다. 토큰은 요청할 때마다 쿠키에서 읽고 어디에도 두지 않는다 */
async function get(path: string | null): Promise<{ ok: true; text: string } | Fail> {
  if (path === null) return { ok: false, reason: 'bad' };
  const bearer = token();
  if (!bearer) return { ok: false, reason: 'auth' };
  const response = await fetch(API_ORIGIN + path, {
    method: 'GET',
    headers: { accept: 'application/json', authorization: `Bearer ${bearer}` },
    credentials: 'omit',
  });
  if (response.status === 401) return { ok: false, reason: 'auth', status: response.status };
  if (!response.ok) return { ok: false, reason: 'http', status: response.status };
  return { ok: true, text: await response.text() };
}

export async function answer(ask: Ask): Promise<Answer<unknown>> {
  switch (ask.type) {
    case 'zyr:ping':
      return { ok: true, data: true };
    case 'zyr:list': {
      const got = await get(listPath(ask.cursor));
      return got.ok ? { ok: true, data: reduceList(got.text) } : got;
    }
    case 'zyr:count': {
      const got = await get(messagesPath(ask.roomId, ask.cursor));
      return got.ok ? { ok: true, data: reduceMessages(JSON.parse(got.text), ask.from, ask.to) } : got;
    }
    case 'zyr:tags': {
      const got = await get(roomPath(ask.roomId));
      return got.ok ? { ok: true, data: reduceTags(JSON.parse(got.text)) } : got;
    }
    default:
      return { ok: false, reason: 'bad' };
  }
}

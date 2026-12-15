// 결산 화면(확장 페이지) → 제타 탭의 content script. 응답에는 숫자와 ID, 플롯 이름, 태그만 실린다.
import type { CountPage, ListPage } from './reduce';

export type Ask =
  | { type: 'zyr:ping' }
  | { type: 'zyr:list'; cursor: string | null }
  | { type: 'zyr:count'; roomId: string; cursor: string | null; from: number; to: number }
  | { type: 'zyr:tags'; roomId: string };

/** auth = 로그인이 풀림, http = 제타가 거절하거나 실패(status), bad = 보낼 수 없는 요청 */
export type Fail = { ok: false; reason: 'auth' | 'http' | 'bad'; status?: number };
export type Answer<T> = { ok: true; data: T } | Fail;

export type AnswerOf<A extends Ask> = A extends { type: 'zyr:ping' }
  ? Answer<true>
  : A extends { type: 'zyr:list' }
    ? Answer<ListPage>
    : A extends { type: 'zyr:count' }
      ? Answer<CountPage>
      : Answer<string[]>;

/** 제타 탭에 묻는 함수. 탭에 닿지 못하면 던진다 */
export type Send = <A extends Ask>(ask: A) => Promise<AnswerOf<A>>;

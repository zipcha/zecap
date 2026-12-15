// 제타 탭(최상위 프레임)에서 실행된다. 결산 화면의 물음을 받아 answer에 넘긴다.
import type { Ask, Fail } from '../shared/protocol';
import { answer } from './answer';

chrome.runtime.onMessage.addListener((ask: Ask, sender, reply) => {
  // 이 확장의 페이지가 보낸 것만 받는다
  if (sender.id !== chrome.runtime.id || typeof ask?.type !== 'string' || !ask.type.startsWith('zyr:')) return;
  answer(ask).then(reply, () => reply({ ok: false, reason: 'http' } satisfies Fail));
  return true; // 나중에 대답한다
});

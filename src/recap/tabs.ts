// 제타 탭을 찾아 content script와 잇는다. 열린 탭이 없으면 뒤에서 하나 열고, 끝나면 그 탭만 닫는다.
import type { Ask, Send } from '../shared/protocol';
import { ZETA_HOME, ZETA_TABS } from '../shared/zeta-map';
import { CollectError } from './collect';

const READY_TRIES = 30;
const READY_EVERY_MS = 500;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function ping(tabId: number): Promise<boolean> {
  try {
    const answer = await chrome.tabs.sendMessage(tabId, { type: 'zyr:ping' } satisfies Ask);
    return answer?.ok === true;
  } catch {
    return false; // 확장을 설치하기 전에 열린 탭에는 content script가 없다
  }
}

export async function connectZeta(): Promise<{ send: Send; close: () => Promise<void> }> {
  const sendTo = (tabId: number) => ((ask: Ask) => chrome.tabs.sendMessage(tabId, ask)) as Send;

  for (const tab of await chrome.tabs.query({ url: ZETA_TABS })) {
    if (tab.id !== undefined && (await ping(tab.id))) return { send: sendTo(tab.id), close: async () => {} };
  }

  const opened = await chrome.tabs.create({ url: ZETA_HOME, active: false });
  const tabId = opened.id!;
  const close = () => chrome.tabs.remove(tabId).catch(() => {});
  for (let i = 0; i < READY_TRIES; i++) {
    await sleep(READY_EVERY_MS);
    if (await ping(tabId)) return { send: sendTo(tabId), close };
  }
  await close();
  throw new CollectError('unreachable');
}

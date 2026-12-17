// 칭호. 성격을 진단하지 않고 기록의 숫자에 별명을 붙인다. 그래서 늘 까닭(숫자)을 같이 보여 준다.
// 친구가 부르는 별명 같은 말투로, 놀려도 기분 나쁘지 않게. 적게 한 사람도 귀여운 이름을 받는다.
//
// 구간은 아직 어림이다. 친구들 데이터를 보고 이 두 표만 고치면 된다.
import type { Title } from './types';

/** 말을 건 플롯 수 → 별명 */
const BY_PLOTS: [min: number, name: string][] = [
  [1000, '플롯 재벌'],
  [500, '플롯 갑부'],
  [300, '플롯 부자'],
  [100, '플롯 단골'],
  [10, '호기심 대장'],
  [0, '일편단심'],
];

/** 가장 길게 이어 온 이야기의 턴 수 → 별명 */
const BY_LONGEST: [min: number, name: string][] = [
  [1000, '수다 대마왕'],
  [300, '프로 수다러'],
  [100, '수다쟁이'],
  [30, '수다 꿈나무'],
  [0, '수다 새싹'],
];

const pick = (table: [number, string][], value: number) => table.find(([min]) => value >= min)![1];
const num = (value: number) => value.toLocaleString('ko-KR');

export const plotTitle = (plots: number) => pick(BY_PLOTS, plots);
export const turnTitle = (longest: number) => pick(BY_LONGEST, longest);
export const tagTitle = (tag: string) => `${tag} 덕후`;

/** 이보다 긴 태그는 합친 칭호에 넣지 않는다. 두 줄을 넘겨 정작 별명이 잘린다 */
const TAG_MAX = 8;

/** 카드에서 모은 칭호를 하나로 합친다. 예: 플롯 부자 + 판타지 + 수다쟁이 */
export function fullTitle(plots: number, longest: number, tag: string | null): Title {
  const middle = tag && [...tag].length <= TAG_MAX ? tag : null;
  return {
    name: [plotTitle(plots), middle, turnTitle(longest)].filter(Boolean).join(' '),
    reason: `플롯 ${num(plots)}개 · 가장 긴 이야기 ${num(longest)}턴`,
  };
}

// 예시 데이터. recap.html?demo=1 에서 쓴다. 플롯 이름과 태그는 전부 지어낸 것이다.
import type { Snapshot } from '../shared/types';

const PLOTS: [id: string, name: string, tags: string[], turns: number][] = [
  ['demo-1', '비 오는 날의 심야 편의점', ['일상', '힐링', '로맨스'], 269],
  ['demo-2', '마왕성 신입 사원 연수 프로그램에 잘못 배정된 용사', ['판타지', '코미디'], 1322],
  ['demo-3', '옆집 탐정 사무소', ['추리', '일상'], 194],
  ['demo-4', '별을 줍는 등대지기', ['판타지', '힐링'], 75],
  ['demo-5', '방과 후 괴담 동아리', ['학교', '미스터리', '코미디'], 64],
  ['demo-6', '은퇴한 기사의 빵집', ['판타지', '일상', '힐링'], 32],
  ['demo-7', '13번 승강장', ['미스터리'], 11],
  ['demo-8', '아직 말을 걸지 않은 이야기', [], 0],
];

export function demoSnapshot(year: number): Snapshot {
  const snapshot: Snapshot = { year, collectedAt: new Date(year, 11, 15).getTime(), rooms: [], plots: {}, skipped: 0 };
  PLOTS.forEach(([plotId, name, tags, turns], i) => {
    snapshot.plots[plotId] = { plotId, name, tags: turns > 0 ? tags : null };
    snapshot.rooms.push({ roomId: `${plotId}-room`, plotId, turns, lastChatAt: new Date(year, i % 12, 10).getTime() });
  });
  return snapshot;
}

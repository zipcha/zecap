// 수집한 것(Snapshot)과 화면에 그릴 것(Recap). 대화 내용은 어디에도 담지 않는다.

/** 대화방 하나. 숫자와 ID뿐이다 */
export type RoomStat = {
  roomId: string;
  plotId: string;
  /** 그 해에 내가 보낸 메시지 수 */
  turns: number;
  /** 마지막으로 대화한 시각(ms) */
  lastChatAt: number;
};

export type PlotInfo = {
  plotId: string;
  name: string;
  /** 표지 주소. 0.1.0에서 모은 기록에는 없다 */
  imageUrl?: string | null;
  /** 제작자가 붙인 해시태그('#'은 뗀 글자). 많이 대화한 플롯만 받아 오므로 나머지는 null */
  tags: string[] | null;
};

export type Snapshot = {
  year: number;
  collectedAt: number;
  rooms: RoomStat[];
  plots: Record<string, PlotInfo>;
  /** 제타가 메시지를 내주지 않아 세지 못한 방의 수 */
  skipped: number;
};

/** 다시 모을 때 이미 센 방과 받은 태그를 건너뛰려고 남겨 두는 것. turns가 null이면 제타가 내주지 않은 방이다 */
export type Cache = {
  counts: Record<string, { year: number; lastChatAt: number; turns: number | null }>;
  tags: Record<string, string[]>;
};

export type PlotRef = { plotId: string; name: string; imageUrl: string | null };

/** 칭호와, 그 칭호가 붙은 까닭(내 기록의 숫자) */
export type Title = { name: string; reason: string };

export type Card =
  | { kind: 'empty' }
  | { kind: 'plot-count'; plots: number; covers: PlotRef[]; title: string }
  | { kind: 'top-plots'; items: (PlotRef & { turns: number })[] }
  | { kind: 'total-turns'; turns: number; perDay: number; longest: PlotRef & { turns: number }; title: string }
  | { kind: 'tags'; items: { tag: string; plots: number; share: number }[]; basis: number; title: string }
  | { kind: 'pick'; items: PlotRef[] }
  | { kind: 'summary'; plots: number; turns: number; covers: PlotRef[]; tags: string[]; title: Title }
  | { kind: 'next-year'; items: PlotRef[] };

export type Recap = {
  year: number;
  /** 그 해가 끝난 뒤에 모았는가. "올해" 대신 "2026년"이라고 말해야 한다 */
  past: boolean;
  /** 카드 배경에 깔 플롯 (1위). 기록이 없으면 null */
  hero: PlotRef | null;
  /** 모을 수 있는 칭호 수. 태그가 없으면 2 */
  titles: 2 | 3;
  cards: Card[];
};

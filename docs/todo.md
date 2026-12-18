# 집에서 이어서 할 것 (2026-12-15 퇴근 전 정리)

## 1. 준비

```bash
git clone https://github.com/zipcha/zecap.git   # 이미 있으면 git pull
cd zecap
npm install
npm run build
git config user.name     # zipcha가 아니면 커밋하기 전에 맞춘다
```

`chrome://extensions` → 개발자 모드 → 압축해제된 확장 프로그램을 로드합니다 → `dist` 폴더.
집 크롬에는 모아 둔 기록이 없어서 처음부터 모은다. 퍼센트가 0부터 올라가는 걸 보기에 오히려 좋다.

## 2. 직접 수정 (단위 01)

턴 수를 세는 동안 퍼센트도 보여 주기. 고칠 곳은 `src/recap/index.ts` 27줄.

- [x] `430 / 1,074` → `430 / 1,074 (40%)`
- [x] 정수로 나오게
- [x] 방이 0개(`total`이 0)일 때도 이상한 글자가 안 나오게
- [x] `npm run typecheck`, `npm run build`, 화면에서 확인
- [x] 커밋: `git add src/recap/index.ts` 다음 `git commit -m "feat: 턴 수를 세는 동안 퍼센트도 보여 주기"`
- [x] [zstack/01-collect.md](zstack/01-collect.md)의 "직접 수정"에 한 일과 막힌 곳 적기

## 3. 이해 확인

- [x] 단위 01을 안 보고 다시 말해 보기: Q1(왜 탭 둘로 나눴나), Q4(왜 책갈피를 글자로 꺼내나)
- [x] 단위 [02](zstack/02-recap.md) 질문 4개와 직접 수정
- [x] 단위 [04](zstack/04-show.md)
- [ ] 단위 [03](zstack/03-draw.md)

Claude Code에 "docs/zstack 이어서 하자. 답을 먼저 알려 주지 말고 힌트만 줘"라고 하면 이어진다.

## 4. 설명서에 채울 것

- [ ] 친구들 반응: 끝까지 봤나, 저장이나 공유를 했나, 다시 대화방에 들어갔나
- [x] 내 결산의 숫자와 칭호
- [x] 이해 확인 결과

## 5. 아직 확인하지 못한 것

- [ ] X에 공유를 누른 뒤 Ctrl+V로 이미지가 붙는가
- [ ] "다른 앱으로 보내기"에서 공유 창이 뜨는가
- [ ] 카드를 눌러 넘긴 뒤 Enter를 누르면 카드 절반에 노란 초점 테두리가 생긴다. 더 작게 보여 줄지 정하기 (`recap.html` 47줄)
- [ ] z-2: 긴 대화방에서 위로 스크롤하면 메시지가 섞이는가. `data-index`가 다시 매겨지는 것을 이 프로젝트에서 봤다 ([spike.md](spike.md) 2번)

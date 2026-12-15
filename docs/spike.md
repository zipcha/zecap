# 스파이크 기록 — 제타 연말 결산

- 확인일: 2026-12-15
- 방법: Claude Code + Claude in Chrome으로 제타 웹을 열어 읽기만 했다. 메시지 전송·수정·삭제·새로하기·이어하기·나가기는 하지 않았다.
- 네트워크: **제타 페이지가 스스로 보낸 요청만** 지켜봤다. 내가 따로 API를 부르지 않았다. 응답은 페이지 안에서 키 이름과 값의 타입으로 바꾼 것만 꺼내 봤다.
- 기록 원칙 (z-2, zeta-branch-map과 같음): 플롯 이름, 대화 내용, 토큰, 사용자 ID, 방 ID는 적지 않는다. ID는 모양만 남긴다 (`{uuid}`, `#13` = 숫자 13자리).

## 한눈에 보는 결론

| # | 질문 | 결과 | 설계에 주는 영향 |
|---|------|------|------------------|
| 1 | 대화 목록에서 알 수 있는 것 | 방 ID, 플롯 ID·이름·이미지, **마지막 대화 시각**이 있다. **메시지 수와 태그는 없다** | 카드 1은 목록만으로 된다. "올해"로 거를 수 있다 |
| 2 | 방별 메시지 수를 원문 없이 알 수 있나 | **없다.** 개수를 주는 응답이 없고, 화면의 `data-index`도 전체 개수가 아니다. 메시지 요청을 끝까지 넘기며 세는 길뿐인데, 그 응답에는 원문이 실려 온다 | 카드 2·3을 만들려면 원문이 실린 응답을 받아 **개수만 세고 버리는** 설계가 필요하다. 싫다면 카드 2·3을 바꿔야 한다 |
| 3 | 목록을 끝까지 불러올 수 있나 | 된다. 20개씩, `nextCursor`가 `null`이면 끝. 마지막 대화가 최근인 순서로 온다 | 올해 것만 필요하면 작년 방이 나오는 순간 멈출 수 있다 |
| 4 | 장르 태그를 읽을 수 있나 | 장르 분류는 없다. 제작자가 붙인 **해시태그**가 있다. 목록에는 없고 방 상세·플롯 프로필에 있다 | 카드 4는 "취향 태그". 태그를 얻으려면 플롯마다 요청이 하나 더 든다 |
| 5 | 플롯·방으로 바로 가는 URL | 플롯 `/{locale}/plots/{uuid}/profile`, 방 `/{locale}/rooms/{uuid}`. 프로필의 버튼이 로그인 상태에서 **"이어서 대화하기"** 다 | 돌아가기는 플롯 프로필로 보낸다 |
| 6 | 보관된 방이 목록에 잡히나 | **안 잡힌다.** 목록은 플롯마다 방 하나다. 보관된 방은 플롯마다 따로 묻는 요청이 있다 | 플롯 단위 합산에 보관 방을 넣으려면 플롯마다 요청이 더 든다. MVP는 목록에 나오는 방만 센다 |

## 1·3. 대화 목록

- 화면: `/{locale}/rooms` (아래 메뉴의 "대화"). 행은 `a[href="/{locale}/rooms/{uuid}"]`이고 가상 스크롤이라 화면 근처 14개쯤만 DOM에 있다.
- 행마다 "고정", **"나가기"** 버튼이 있다. 확장은 이 화면에서 아무것도 누르지 않는다.
- 요청: `GET api.zeta-ai.io/v2/rooms`

| 파라미터 | 값 |
|----------|----|
| `limit` | `20` |
| `modes` | `STORY_CHAT,VISUAL_NOVEL` |
| `orderBy.property` / `orderBy.direction` | `LAST_MESSAGE_TIME` / `DESC` |
| `cursor` | 첫 요청에는 없다. 그다음부터 앞 응답의 `nextCursor` |

응답 (77쪽을 합쳐 본 키와 타입):

```
rooms[]
  id                      uuid
  updatedAt               ISO 시각            ← 마지막 대화 시각으로 쓴다
  unreadCount             number
  isPinned / pinnedAt     boolean / null
  plotVersion             null | number
  lastMessage             null | { id, contents[] { type: TEXT|INFO_BOX|IMAGE, text, … } }   ← 원문 미리보기가 실려 온다
  plot
    id                    uuid (드물게 uuid가 아닌 글자)
    name                  string
    imageUrl              url
    mode                  STORY_CHAT | VISUAL_NOVEL
    interactionCountWithRegen   number         ← 플롯 전체의 숫자다. 내 대화 수가 아니다
    isPrivate, updatedAt, characters[], supportedFeatures[], originatedId
nextCursor                number(19자리) | null
```

- `nextCursor`는 그 쪽 마지막 방의 마지막 대화 시각을 나노초로 적은 숫자로 보인다 (쪽을 넘길수록 작아지고, 초로 바꾸면 `updatedAt`의 연도와 맞는다).
- 끝 조건: 마지막 쪽은 20개보다 적고(5개) `nextCursor`가 `null`이다.
- **메시지 수, 턴 수, 해시태그에 해당하는 키가 없다.**
- `lastMessage.id`는 대부분 `MESSAGE-#13-{4자}`다. 13자리 숫자는 시각으로 보이고 순번이 아니다.

이 계정에서 잰 값 (목록을 끝까지 스크롤)

| 항목 | 값 |
|------|----|
| 방 | 1,525개 (77쪽) |
| 서로 다른 플롯 | 1,525개 (방 수와 같다 → 목록에는 플롯마다 방 하나) |
| 마지막 대화 연도 | 2026년 1,074 / 2025년 367 / 2024년 84 |
| 올해 방까지만 받으면 | 54쪽 |
| 모드 | `STORY_CHAT`이 거의 전부, `VISUAL_NOVEL` 소수 |
| 걸린 시간 | 화면을 0.5~0.9초마다 끝으로 내려 77쪽에 1분 남짓 |

## 2. 메시지 수

세 가지를 봤고 **셋 다 원문 없이는 개수를 주지 않는다.**

| 길 | 결과 |
|----|------|
| 목록 응답 | 개수 키가 없다 |
| 방 상세 `GET /v1/rooms/{uuid}` | `id`, `createdAt`, `isActive`, `title`, `unreadCount`, `savedAt`, `introId`, `lastMessage`, `plot{…}`. **개수 키가 없다** |
| 메시지 `GET /v1/rooms/{uuid}/messages?limit=31[&cursor=…]` | `messages[]`, `nextCursor`, `prevCursor`. **전체 개수(total) 키가 없다.** 더 옛 메시지는 `nextCursor`로 넘긴다. 끝이면 `null` |
| 화면의 `data-index` | **전체 개수가 아니다.** 아래 참고 |

메시지 하나의 키: `id`, `roomId`, `sender{id, type: USER|BOT}`, `contents[]{type, speakerName, position: LEFT|RIGHT|NARRATOR, text}`, `messageTime`, `isIntro`, `edited`, `candidateId`, `bookmarkId`, `chatModelType` 등.

- **`data-index`는 지금 불러온 메시지 안에서의 순번이다.** 메시지가 31개를 넘는 방에 들어가니 마지막 행이 31이었다. 위로 올려 옛 메시지를 더 불러오자 같은 행들의 번호가 다시 매겨졌다 (`19..31` → `7..32` → `2..28` → `0..13`). zeta-branch-map에서 본 "칸 번호가 안 바뀐다"는 짧은 방에서만 맞는 말이다.
- 그래서 화면으로 개수를 알려면 대화를 맨 위까지 전부 스크롤해야 한다. 방이 천 개가 넘으면 할 수 없다.
- 메시지 요청 하나는 70~90ms였다 (5번).
- 처음 들어가 본 방 6개 가운데 5개는 한 쪽(31개 이하)으로 끝났다. 표본이 작아 비율로 쓸 수는 없다.

**턴 수 규칙**: 메시지에 `sender.type`이 있으므로, 센다면 "내가 보낸 메시지(`USER`) 수 = 턴 수"로 정확히 셀 수 있다. 인트로(`isIntro`)는 저절로 빠진다. 지금 코드의 임시 규칙(`메시지 ÷ 2`)은 수집 방식이 정해지면 이것으로 바꾼다.

## 4. 태그

- 플롯 프로필 화면 제목 아래에 해시태그가 있다.
  - 묶음: `[data-sentry-component="Hashtags"]`
  - 태그 하나: `a[href*="/search"]`, 주소는 `/{locale}/search?keyword=…&source=PLOT_PROFILE`. 글자는 `#`으로 시작한다.
  - 같은 화면의 추천 플롯 카드에도 태그 링크가 있는데 `source=PLOT_CARD`다. **`source`로 구분해야 그 플롯의 태그만 잡힌다** (구분하지 않으면 2개가 아니라 56개가 잡혔다).
- 방 상세 응답 `GET /v1/rooms/{uuid}`의 `plot.hashtags[]`에도 있다 (글자 배열). 같은 응답에 플롯 설명과 인트로 글도 실려 온다.
- 목록 응답에는 없다.
- 태그는 제작자가 자유롭게 쓴 글자다. 정해진 장르 목록이 아니고 플롯 고유의 낱말이 섞인다. 플롯 데이터에 `genre` 키는 없다 (`contestCategory`는 있지만 본 방에서는 `null`).

**설계에 주는 영향**
- 카드 4는 "장르 분포"가 아니라 **"취향 태그"** 다. 즐긴 플롯 가운데 그 태그가 붙은 플롯 수로 센다 (`tagShare`). 태그는 플롯마다 여러 개라 비율의 합이 100%가 아니어서 막대로 그린다.
- 태그는 플롯마다 요청이 하나씩 든다. 올해 플롯 전부(이 계정 1,074개)가 아니라 **많이 대화한 플롯 몇십 개**의 태그만 받는 쪽이 현실적이다.
- 플롯 고유 낱말이 상위에 올라올 수 있다. 실제 데이터로 보고, 플롯 하나에만 붙은 태그를 뺄지 정한다.

## 5. URL

| 대상 | 모양 | 비고 |
|------|------|------|
| 대화 목록 | `https://zeta-ai.io/{locale}/rooms` | |
| 대화방 | `https://zeta-ai.io/{locale}/rooms/{uuid}` | |
| 플롯 프로필 | `https://zeta-ai.io/{locale}/plots/{uuid}/profile` | 대화방 헤더의 `Open plot profile`로 가면 `?fromRoom=true`가 붙는다 |
| 태그 검색 | `/{locale}/search?keyword=…&source=…` | |
| 제작자 | `/{locale}/creators/{uuid}/profile` | |

- 프로필 화면 아래 버튼: 로그아웃 상태 **"대화 시작하기"**, 대화한 적 있는 플롯에서 로그인 상태 **"이어서 대화하기"**.
- 프로필 화면이 열릴 때 제타가 `GET /v1/rooms/active-room-id?plotId=…`를 보낸다. 그 플롯의 활성 방을 찾아 버튼에 잇는 것으로 보인다 (버튼을 눌러 보지는 않았다).

**설계에 주는 영향**: "이 플롯으로 돌아가기"는 플롯 프로필 주소로 보낸다 (`plotUrl`). 한 번 더 누르면 하던 대화로 이어진다. 방 주소로 바로 보내지 않는 이유는, 목록의 방이 보관 상태일 수 있고 보관된 방은 주소로 열어도 이어 갈 수 없기 때문이다 (zeta-branch-map 3-10).

## 6. 보관된 방

- 대화방 ☰ → "이어하기"를 열면 요청 두 개가 나간다.
  - `GET /v1/rooms/saved?plotId=…&limit=…` → `rooms[]`, `nextCursor`
  - `GET /v1/rooms/plots/{uuid}/saved-room-status` → `count`, `maxCount` (화면의 `0/100`)
- 열어 본 플롯은 보관된 방이 0개라 `rooms[]` 안의 모양은 보지 못했다.
- 목록(`/v2/rooms`)은 방 수와 플롯 수가 같았다. 보관된 방은 거기에 없다.

**설계에 주는 영향**: 보관 방까지 합산하려면 플롯마다 요청이 하나 이상 더 든다. MVP는 목록에 나오는 방(플롯마다 하나)만 세고 한계로 적는다. 그러면 "플롯 단위 합산"과 "방 하나의 턴 수"가 같은 값이 되어, 카드 2(TOP 3)의 1위와 카드 3(가장 긴 방)이 같은 플롯이 된다 → 카드 3을 다르게 잡을지 정해야 한다.

## 수집 방식 비교

올해 방이 1,074개인 이 계정 기준.

| 방식 | 요청 수 | 얻는 것 | 원문 |
|------|---------|---------|------|
| 목록만 | 54 | 카드 1 (플롯 수). 카드 2·3·4는 못 만든다 | 방마다 마지막 메시지 미리보기가 응답에 실려 온다 (쓰지 않고 버린다) |
| 목록 + 방마다 메시지 세기 | 54 + 방마다 1번 이상(1,074~) + 긴 방의 다음 쪽들 | 카드 1·2·3. 턴 수가 정확하다 | 모든 메시지 원문이 응답에 실려 온다. 보낸 쪽(`sender.type`)만 세고 버린다 |
| 위 + 상위 플롯의 태그 | + 몇십 번 | 카드 4까지 | 플롯 설명·인트로 글이 응답에 실려 온다 |
| 화면만 읽기 | (제타가 같은 목록 요청을 보낸다) | 목록만 방식과 같다. 턴 수는 `data-index`로 알 수 없다 | 화면에 그려진다 |

- 화면만 읽는 방식으로는 카드 2·3을 만들 수 없다. 이 길은 닫혔다.
- 요청 하나가 70~90ms이므로 메시지 세기는 쉬지 않고 보내면 몇 분, 간격을 두면 10분 안팎으로 어림한다 (긴 방이 얼마나 많은지에 달려 있어 재 보지는 못했다).
- 비공식 API를 한 번에 천 번 넘게 부르게 된다. 간격을 두고, 진행 상황을 보여 주고, 받은 숫자를 저장해 다시 열 때 이어서 하게 만들어야 한다.

## 만들면서 더 확인한 것

수집 방식을 "메시지 API로 세기"로 정한 뒤(decisions.md D2), 확장이 같은 요청을 보낼 수 있는지 제타 탭 안에서 확인했다. 이때부터는 직접 GET을 보냈다. 전부 읽기 요청이고, 결과로는 개수와 상태 코드만 꺼냈다.

| 확인한 것 | 결과 |
|-----------|------|
| 인증 | 제타 페이지는 `Authorization: Bearer {토큰}`을 보낸다. 토큰은 `zeta-ai.io`의 `TOKEN` 쿠키 값과 같다 (자바스크립트로 읽히는 쿠키, JWT 모양). 쿠키 자체는 요청에 실리지 않는다 (`withCredentials`가 꺼져 있다) |
| 필요한 헤더 | `accept`와 `authorization`만으로 200이 온다. 제타가 같이 보내는 `x-client-*` 헤더는 없어도 된다 |
| 목록 `limit` | 100을 청하면 **50개**가 온다. 50이 최대다 → 올해 방 1,074개에 22쪽 |
| 메시지 `limit` | 200을 청해 62개짜리 방을 한 번에 받았다. 최대치는 모른다 (200을 청하고 주는 만큼 받는다) |
| 메시지 순서 | 한 쪽 안에서는 옛것부터. `nextCursor`는 더 옛 쪽 |
| 메시지 커서 모양 | `{uuid}:MESSAGE-#13-{4자}:#2` (글자, 숫자, `-`, `:`) |
| `VISUAL_NOVEL` 방 | `v1/rooms/{uuid}`와 `v1/rooms/{uuid}/messages`가 둘 다 **404**(`NOT_FOUND`)다. 다른 경로를 쓰는 것으로 보인다 |
| 목록 `modes=STORY_CHAT` | 된다. `VISUAL_NOVEL` 방이 빠진다 |
| 마지막 메시지가 `EMPTY`인 방 | 메시지 0개로 200이 온다 (열기만 하고 말을 안 건 방) |

**표본 실행**: 확장과 같은 코드(`tools/live-sample.ts`)로 최근 방 100개만 모아 봤다.

| 항목 | 값 |
|------|----|
| 요청 | 132번 (목록 2 + 메시지 100 + 태그 30), 전부 200 |
| 걸린 시간 | 3.7초 (방 사이에 쉬지 않고, 한꺼번에 3개씩) |
| 말을 건 플롯 | 100개 중 84개 |
| 방별 턴 수 | 0턴 16개, 1~10턴 59개, 11~100턴 25개, 100턴 넘는 방 없음 |
| 태그가 있는 플롯 | 상위 30개 중 29개 |

- 처음에는 `VISUAL_NOVEL` 방 하나의 404 때문에 전체 수집이 멈췄다. 목록에서 그 모드를 빼고, 그래도 404 같은 응답이 오는 방은 그 방만 건너뛰게 고쳤다.
- 쉬지 않으면 1초에 30번 넘게 묻게 된다. 막히지는 않았지만, 방 하나를 끝낼 때마다 0.1초 쉬게 했다 (`ROOM_GAP_MS`). 올해 방 1,074개면 1분 남짓으로 어림한다. 전체를 돌려 보지는 않았다.

**설계에 주는 영향**
- 토큰은 content script가 요청할 때마다 쿠키에서 읽어 헤더에만 넣는다. 저장하지 않고 다른 곳으로 보내지 않는다.
- "수집 방식 비교"의 어림(10분 안팎)은 너무 컸다. 방 대부분이 한 번의 요청으로 끝난다.
- `VISUAL_NOVEL` 플롯은 결산에 들어가지 않는다 (이 계정에서는 1,525개 중 5개쯤).

## 본 요청 경로

API는 `api.zeta-ai.io`에 있고 버전은 `v1`, `v2`가 섞여 있다. 전부 `GET`이다.

| 화면 | 경로 |
|------|------|
| 홈 | `v1/users/me`, `v1/infinite-plots?limit,cursor`, `v1/infinite-plots/tabs`, `v1/special-curation`, `v1/home-special-curation`, `v1/feature-flags?keys`, `v1/popups`, `v1/notifications/latest-updated-at` |
| 대화 목록 | **`v2/rooms?limit,modes,orderBy.property,orderBy.direction,cursor`**, `v1/rooms/highlight`, `v1/plots/scrapped?limit,modes` |
| 대화방 | **`v1/rooms/{uuid}`**, **`v1/rooms/{uuid}/messages?limit,cursor`**, `v1/rooms/{uuid}/messages/{messageId}/candidates?limit`, `v1/rooms/{uuid}/model-setting`, `v1/rooms/{uuid}/settings/cyoa`, `v1/plots/{uuid}/rooms/{uuid}/user-personas/selected`, `v1/plots/{uuid}/plugins`, `v1/chat-model-configs?roomId` |
| 이어하기 | **`v1/rooms/saved?plotId,limit`**, **`v1/rooms/plots/{uuid}/saved-room-status`** |
| 플롯 프로필 | **`v1/rooms/active-room-id?plotId`**, `v2/plots/{uuid}/likes/summary`, `v1/plots/{uuid}/comments?sort,limit`, `v1/zlabs/plots/{uuid}/related?count`, `v1/plots/{uuid}/scraps?mode` |

- 대화방의 API 요청은 iframe이 아니라 **최상위 프레임(`zeta-ai.io`)** 이 보낸다. 확장이 부른다면 최상위 content script 하나로 된다.
- 인증은 "만들면서 더 확인한 것"에 적었다.

## 도구에 관해 알게 된 것

- Claude 확장이 연결된 크롬이 둘이었고, 처음 쓴 쪽은 제타에 로그아웃 상태였다. 로그인된 쪽으로 바꿔서 이어 갔다.
- Claude in Chrome의 탭에서 `http://127.0.0.1:4173`과 `http://localhost:4173`이 오류 페이지로 떴다 (같은 컴퓨터의 PowerShell에서는 200). 원인은 확인하지 않았다. 그래서 결산 화면은 별도 프로필의 헤드리스 크롬으로 확인한다: `tools/serve.mjs`, `tools/check-recap.mjs`.
- 응답 모양은 최상위 프레임의 `fetch`와 `XMLHttpRequest`를 감싸 키와 타입만 적게 해서 봤다. 대문자로만 된 짧은 값을 상수로 보고 그대로 적게 했더니 플롯 이름 두 개가 섞여 나왔다. 기록에는 옮기지 않았다.
- 접근성 트리로 버튼을 찾으면 목록 행의 미리보기 글이 같이 딸려 온다. 기록에는 옮기지 않았다.

## 테스트가 남긴 것

- 대화방 6개에 들어갔다 (목록 위쪽 6개). 안 읽음 표시가 있었다면 사라졌을 수 있다.
- 한 방에서 위로 세 번 스크롤했고, ☰ 메뉴와 "이어하기" 창을 열었다 닫았다. 보내거나 바꾼 것은 없다.
- 직접 보낸 GET은 모두 합쳐 400번쯤이다 (표본 실행 세 번과 원인 찾기). 쓰기 요청은 없다.
- 로그아웃 상태였던 다른 크롬에 제타 탭 하나가 열린 채 남아 있을 수 있다.

## 아직 모르는 것

- [x] 요청에 인증이 실리는 방식 → "만들면서 더 확인한 것"
- [x] 메시지 요청의 `limit`를 31보다 크게 줄 수 있는가 → 200을 청해 62개를 받았다. 최대치는 모른다
- [ ] 확장의 content script에서 보낸 요청도 똑같이 통하는가 (페이지 안에서 보낸 것만 확인했다. 확장을 설치해 봐야 안다)
- [ ] 요청을 빠르게 많이 보내면 제타가 막는가 (132번까지는 안 막혔다. 천 번 넘는 전체 실행은 안 해 봤다)
- [ ] 긴 방이 얼마나 많은가, 수백 턴짜리 방에서 메시지 넘기기가 끝까지 맞는가 (표본에는 100턴 넘는 방이 없었다)
- [ ] `VISUAL_NOVEL` 방의 메시지 경로
- [ ] `/v1/rooms/saved`의 방 하나 모양
- [ ] `updatedAt`이 마지막 대화 시각과 정확히 같은가 (연도는 맞았다. 고정·이름 변경 같은 일로도 바뀌는지는 모른다)
- [ ] `plot.id`가 uuid가 아닌 방, `lastMessage`가 `null`이거나 `id`가 `EMPTY`인 방의 정체
- [ ] 삭제되거나 비공개가 된 플롯의 프로필 주소로 가면 무엇이 나오는가

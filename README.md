# LEGEND (가제)

퇴마 소재의 협동 서바이벌 RPG. 마을 서관진을 거점으로, 몰려오는 요괴 떼를 버티며 열 편을 넘는다.
게임 엔진 없이 Node 22 와 TypeScript, 브라우저의 Canvas 로 만든다.

## 실행

```
pnpm install        처음 한 번
npm run play        게임을 띄우고 브라우저를 연다 (http://localhost:8080)
```

- `npm run play -- 2` 동료 봇 둘과 함께
- `npm run play -- --lan` 같은 공유기의 다른 PC 에서도 접속
- `npm run play -- --all-stages` 시험용. 모든 편을 연다(`LEGEND_SAVES` 로 저장 파일을 따로 둔다)

## 조작

| 키 | 하는 일 |
|---|---|
| W A S D | 이동. 무공은 저절로 나간다 |
| Space | 보법(회피). 검객은 스친 적을 벤다 |
| 1 2 3 | 레벨업 선택 |
| R | 선택지 다시 뽑기 |
| K | 경지(스킬트리) |
| M | 지도. 땅을 골라 나선다 |
| I | 가방과 능력치 |
| H 두 번 | 판 접기 |

같은 이름과 역할로 들어오면 키운 인물이 이어진다. 저장은 `saves/profiles.json`.

## 고치는 곳

| 고치고 싶은 것 | 고치는 곳 | 그 뒤에 |
|---|---|---|
| 요괴, 무공, 심법, 경지, 편, 아이템, 능력치 공식의 수치 | `data/*.csv` (엑셀) | `npm run data` |
| 스킬과 경공 기획안 180종의 수치 | `data/스킬.csv`, 글은 `세계관/체계/` 의 인물별 노트 | `npm run check` |
| 이름과 줄거리 | 옵시디언 보관함 `세계관/` | `npm run check` |
| 그림 | `public/assets/` 에 정해진 이름으로 | `npm run art` 로 어디까지 넣었는지 본다 |

## 확인

```
npm run check            타입 검사, 규칙 검사, 테스트
npm run verify           봇이 열 편을 실제로 넘는지
npm run verify:screens   진짜 브라우저로 몰아 보고 증거/화면/ 에 찍는다
```

일하는 규칙과 그것을 지키게 하는 장치는 `CLAUDE.md`, 만드는 쪽의 기록은 `세계관/제작/` 에 있다.

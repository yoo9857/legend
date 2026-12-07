---
name: verify-legend
description: LEGEND 게임이 실제로 도는지 확인한다. 규칙, 수치, 화면을 바꾼 뒤 끝났다고 말하기 전에 쓴다. 타입 검사 통과는 증거가 아니다.
---

# LEGEND 검증

바꾼 것에 맞는 명령을 고르고, 그 출력이나 찍힌 화면을 답에 붙인다. 돌리지 못한 것은 못 돌렸다고 적는다.

## 무엇을 바꿨나 → 무엇을 돌리나

| 바꾼 것 | 명령 |
|---|---|
| 무엇이든 | `npm run check` |
| `src/data/`, `src/sim/` (수치, 규칙) | `npm run verify` |
| `src/client/`, `public/` (화면) | `npm run verify:screens` |
| 한 편의 밸런스 | `npm run saga-sim -- 1 1 60 blade` (역할을 archer, mystic 으로도) |

## Launch
`npm run verify:screens` 가 게임(포트 8197, 임시 저장 파일)과 헤드리스 크롬을 스스로 띄운다. 손으로 볼 때는 `npm run play`.
진짜 저장은 `saves/profiles.json` 이다. 검증 도구는 `LEGEND_SAVES` 로 다른 자리를 쓰므로 건드리지 않는다.

## Doctor
- `node --version` 이 22.18 이상인가.
- 크롬이나 엣지가 `tools/verify-screens.mjs` 의 `BROWSERS` 경로에 있는가.
- 포트 8197, 9347 이 비어 있는가.

## Drive
주소 인자로 사람 없이 몬다.
- `?auto=blade|archer|mystic` 선택 화면을 건너뛴다. `&name=이름` 으로 인물을 고른다.
- `&demo` 봇이 조작한다. 마을에 있으면 열린 편 가운데 가장 높은 편으로 나선다. `&stage=N` 으로 편을 정한다.
- 화면 요소: `#hub .stage`(편 단추), `#levelup .card`(선택지), `#result`(결과 창).

## Evidence
- `npm run check` 의 마지막 줄들(통과 수).
- `npm run verify` 의 판별 표와 "검증 통과" 줄.
- `증거/화면/` 의 PNG 다섯 장: 거점, 여는 글, 레벨업, 싸움, 결과.

## Cleanup
검증 도구는 띄운 게임과 브라우저를 스스로 끄고 임시 폴더를 지운다. 중간에 죽였으면 8197 포트의 node 를 끈다.

## 기능과 그 증거
| 기능 | 통과의 증거 |
|---|---|
| 거점 | 새 인물은 1편만 열려 있다. 화면 1 |
| 판 시작 | 출정 창이 닫히고 여는 글이 뜬다. 화면 2 |
| 자동 공격과 레벨업 | 가만히 서 있어도 90초 안에 선택지 석 장이 뜨고, 고르면 닫힌다. 화면 3 |
| 떼와 우두머리 | 봇이 판을 끝까지 몬다. 화면 4 |
| 결과와 성장 | 결과 창에 시간, 처치, 금화, 수련 경험이 나온다. 화면 5 |
| 저장 | `test:온라인 흐름: 봇이 1편을 넘기고, 다시 접속하면 키운 인물이 이어진다` |

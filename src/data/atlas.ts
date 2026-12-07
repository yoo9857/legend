import { RULES } from './generated.ts';

export type PlaceKind = 'town' | 'valley' | 'cave' | 'castle' | 'mountain' | 'forest' | 'stone' | 'gate' | 'sect' | 'ruin';
export type Layer = 'up' | 'down';

export type Place = {
  name: string;
  layer: Layer;
  x: number;
  y: number;
  kind: PlaceKind;
  text: string;
  stage?: number;
};

export const ATLAS_W = 860;
export const ATLAS_H = 540;
export const UNDER_GATE = RULES.under_gate;
export const LAYER_NAMES: Record<Layer, string> = { up: '땅 위', down: '땅 아래' };
export const KIND_NAMES: Record<PlaceKind, string> = { town: '마을', valley: '골짜기', cave: '굴', castle: '성', mountain: '산', forest: '숲', stone: '돌', gate: '문', sect: '문파의 거점', ruin: '무너진 자리' };

export const PLACES: Place[] = [
  { name: '서관진', layer: 'up', x: 150, y: 400, kind: 'town', stage: 1, text: '길이 시작되는 마을. 거점이다. 마을 밖에 마물이 늘었다.' },
  { name: '등룡곡', layer: 'up', x: 300, y: 305, kind: 'valley', stage: 2, text: '창성굴이 있는 골짜기.' },
  { name: '창성굴', layer: 'up', x: 352, y: 248, kind: 'cave', text: '문은 폭약으로만 열린다. 문 앞에 옛 검객이 있고, 그 아들이 굴 안에 있다.' },
  { name: '창성', layer: 'up', x: 478, y: 196, kind: 'castle', text: '첫 마도 전쟁의 중심. 마물을 성 안으로 끌어들인 뒤 봉인되어 죽음의 땅이 되었다.' },
  { name: '설산마의 산', layer: 'up', x: 245, y: 118, kind: 'mountain', stage: 3, text: '폭약에 드는 재료가 이 산의 설산마에게서 나온다.' },
  { name: '한산', layer: 'up', x: 104, y: 168, kind: 'ruin', text: '한검문이 무너진 자리.' },
  { name: '청라원', layer: 'up', x: 84, y: 292, kind: 'sect', text: '결사가 있는 곳.' },
  { name: '청림곡', layer: 'up', x: 522, y: 402, kind: 'forest', stage: 4, text: '갈기수가 있는 숲 골짜기. 죽으면 계수나무 가지가 떨어진다.' },
  { name: '해골 문', layer: 'up', x: 598, y: 452, kind: 'gate', text: '청림곡에 있다. 서곡마군의 열쇠로 연다.' },
  { name: '천성석', layer: 'up', x: 408, y: 338, kind: 'stone', stage: 5, text: '깨면 힘이 생긴다는 돌. 정심수를 부으면 갈라지고, 안에 칼이 박혀 있다.' },
  { name: '운림촌', layer: 'up', x: 684, y: 338, kind: 'town', stage: 6, text: '하린과 하 부인이 있는 마을. 설무진만 밟는 곁가지다.' },
  { name: '백호굴', layer: 'up', x: 772, y: 236, kind: 'cave', stage: 7, text: '대왕호가 있는 굴. 자격에 필요하다.' },
  { name: '창성 마문', layer: 'up', x: 572, y: 112, kind: 'gate', stage: 8, text: '증표와 자격이 둘 다 있어야 열린다. 석상 너머에 적살마가 봉인되어 있다.' },
  { name: '별마루', layer: 'up', x: 776, y: 92, kind: 'sect', text: '유성루가 있는 곳.' },
  { name: '영구곡', layer: 'up', x: 742, y: 446, kind: 'valley', text: '영구의 눈물이 있는 골짜기. 본줄과 따로인 의뢰다.' },
  { name: '망혼강', layer: 'up', x: 330, y: 490, kind: 'valley', text: '마물이 막아 왕래가 끊긴 강.' },
  { name: '사명촌', layer: 'down', x: 196, y: 318, kind: 'town', text: '땅 아래 마을. 잡혀 온 사람들의 묵시전이 있다.' },
  { name: '웅석촌', layer: 'down', x: 660, y: 318, kind: 'town', text: '땅 아래의 다른 마을.' },
  { name: '마루굴', layer: 'down', x: 296, y: 170, kind: 'cave', stage: 9, text: '목연이 서곡마군에게 갇힌 굴.' },
  { name: '흑천성', layer: 'down', x: 432, y: 250, kind: 'castle', text: '한천검을 주문으로 부르는 성. 흑천마존은 성 안에 없다.' },
  { name: '암맥굴', layer: 'down', x: 452, y: 446, kind: 'cave', stage: 10, text: '남쪽 비밀 통로. 수정 열쇠로 간다.' },
];

export const ROUTES: [string, string][] = [
  ['서관진', '등룡곡'],
  ['등룡곡', '창성굴'],
  ['등룡곡', '설산마의 산'],
  ['창성굴', '창성'],
  ['등룡곡', '천성석'],
  ['천성석', '청림곡'],
  ['청림곡', '해골 문'],
  ['청림곡', '운림촌'],
  ['운림촌', '백호굴'],
  ['운림촌', '영구곡'],
  ['창성', '창성 마문'],
  ['백호굴', '창성 마문'],
  ['서관진', '청라원'],
  ['청라원', '한산'],
  ['창성 마문', '별마루'],
  ['사명촌', '마루굴'],
  ['마루굴', '흑천성'],
  ['흑천성', '웅석촌'],
  ['흑천성', '암맥굴'],
  ['사명촌', '암맥굴'],
];

export const REGION_LABELS: { layer: Layer; x: number; y: number; text: string }[] = [
  { layer: 'down', x: 150, y: 120, text: '서곡' },
  { layer: 'down', x: 700, y: 120, text: '동악' },
];

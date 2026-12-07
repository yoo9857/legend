// 시뮬레이션 상태 타입. 단위: 위치 = 타일(실수), 시간 = 초.
export type Vec = { x: number; y: number };

export type ClassId = 'blade' | 'archer' | 'mystic';
export type StatKey = 'might' | 'vigor' | 'mind' | 'agility';
export type Stats = Record<StatKey, number>;
export type Slot = 'weapon' | 'armor' | 'charm';

export type Item = {
  id: number;
  name: string;
  slot: Slot;
  rarity: number; // 0 일반 ~ 3 전설
  ilvl: number;
  atk: number;
  def: number;
  stats: Partial<Stats>;
};

/** 클라이언트가 매 틱 보내는 조작. 서버는 최신 값만 보관한다. */
export type Input = {
  mx: number; // 이동 방향
  my: number;
  ax: number; // 조준 방향
  ay: number;
  attack: boolean;
  skill: number; // 0 없음, 1~2 스킬 슬롯
};

export type Player = {
  id: number;
  name: string;
  cls: ClassId;
  pos: Vec;
  facing: Vec;
  level: number;
  exp: number;
  statPoints: number;
  base: Stats;
  // 파생 능력치 (recompute 로 갱신)
  hp: number;
  mp: number;
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  speed: number;
  crit: number;
  cd: number[]; // [기본공격, 스킬1, 스킬2] 남은 재사용 시간
  alive: boolean;
  respawn: number;
  gold: number;
  equip: Partial<Record<Slot, Item>>;
  bag: Item[];
  input: Input;
  cleared: number; // 깬 편 가운데 가장 높은 것 (사가 모드)
  run?: RunState; // 판 안에서만 있다
};

/** 판 안에서만 쌓이고 판이 끝나면 사라지는 성장 */
export type RunState = {
  level: number;
  exp: number;
  weapons: { id: string; lv: number; cd: number }[];
  passives: Record<string, number>;
  choices: string[]; // 고르기를 기다리는 선택지. 비어 있지 않으면 세계가 멈춘다.
  queued: number; // 아직 선택지를 펴지 않은 레벨업 수
  rerolls: number; // 남은 다시 뽑기
  gold: number;
  kills: number;
  dash: number; // 보법 재사용 남은 시간
  invuln: number; // 맞지 않는 남은 시간
};

/** 판 밖으로 들고 나가는 것. 저장 파일에 이것만 적는다. */
export type Profile = {
  level: number;
  exp: number;
  statPoints: number;
  base: Stats;
  gold: number;
  equip: Partial<Record<Slot, Item>>;
  bag: Item[];
  cleared: number;
};

export type MonsterState = 'idle' | 'chase' | 'windup' | 'return';

export type Monster = {
  id: number;
  type: string;
  pos: Vec;
  home: Vec;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  state: MonsterState;
  target: number;
  timer: number; // 공격 예비동작 남은 시간
  cd: number;
  path: Vec[];
  repath: number;
  guardian: boolean; // 처치해야 출구가 열리는 수문장. 사가 모드에서는 정예, 우두머리.
  pat: number; // 우두머리: 다음 공격 차례
  act: string; // 우두머리: 예비동작 중인 공격
  aim: Vec; // 우두머리: 돌진 방향
  orb: number; // 혼불에 다시 맞을 수 있는 시각(판 시간)
};

export type Projectile = {
  id: number;
  owner: number;
  team: 0 | 1; // 0 플레이어, 1 요괴
  pos: Vec;
  vel: Vec;
  ttl: number;
  atk: number;
  mult: number;
  crit: number;
  pierce: number;
  explode: number; // 0 보다 크면 착탄 시 범위 피해 반경
  hit: number[];
};

export type Drop = {
  id: number;
  pos: Vec;
  kind: 'gold' | 'potion' | 'item' | 'exp';
  amount: number;
  item?: Item;
};

export type GameEvent =
  | { e: 'hit'; target: number; amount: number; crit: boolean }
  | { e: 'heal'; target: number; amount: number }
  | { e: 'die'; id: number }
  | { e: 'level'; id: number; level: number }
  | { e: 'loot'; id: number; name: string }
  | { e: 'floor'; floor: number }
  | { e: 'fx'; k: 'arc' | 'ring'; x: number; y: number; r: number; dir?: number; half?: number; c: number } // c: 0 검 1 활 2 주 3 요괴
  | { e: 'stage'; stage: number }
  | { e: 'boss'; name: string }
  | { e: 'result'; id: number; win: boolean; stage: number; time: number; kills: number; gold: number; exp: number; item: string };

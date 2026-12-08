// data/*.csv (엑셀로 고치는 원본) 를 읽어 검증하고, 게임이 읽는 src/data/generated.ts 와 옵시디언 표(세계관/제작/표/)를 만든다.
//   node tools/build-data.ts          만든다
//   node tools/build-data.ts --check  만들지 않고, 지금 파일이 CSV 와 어긋나는지만 본다(어긋나면 종료 코드 1)
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const errors: string[] = [];

type Row = { line: number; file: string; cells: Record<string, string> };

function parseCsv(name: string): Row[] {
  const file = `data/${name}.csv`;
  const text = readFileSync(join(ROOT, file), 'utf8').replace(/^﻿/, '');
  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      table.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    table.push(row);
  }
  const head = table[0].map((h) => h.trim());
  return table
    .slice(1)
    .map((cells, i) => ({ line: i + 2, file, cells: Object.fromEntries(head.map((h, k) => [h, (cells[k] ?? '').trim()])) }))
    .filter((r) => Object.values(r.cells).some((v) => v !== ''));
}

const fail = (r: Row, col: string, why: string) => void errors.push(`${r.file} ${r.line}행 '${col}': ${why}`);

function str(r: Row, col: string, required = true): string {
  const v = r.cells[col];
  if (v === undefined) fail(r, col, '이 열이 없다');
  else if (required && v === '') fail(r, col, '비어 있다');
  return v ?? '';
}

function num(r: Row, col: string, fallback?: number): number {
  const v = r.cells[col];
  if (v === undefined) fail(r, col, '이 열이 없다');
  if (v === undefined || v === '') {
    if (fallback === undefined) fail(r, col, '비어 있다');
    return fallback ?? 0;
  }
  const n = Number(v);
  if (!Number.isFinite(n)) fail(r, col, `숫자가 아니다 "${v}"`);
  return n;
}

const optNum = (r: Row, col: string): number | undefined => (r.cells[col] === '' || r.cells[col] === undefined ? undefined : num(r, col));
const list = (r: Row, col: string): string[] => (r.cells[col] ?? '').split(/\s+/).filter(Boolean);
const oneOf = <T extends string>(r: Row, col: string, allowed: readonly T[]): T => {
  const v = str(r, col);
  if (!allowed.includes(v as T)) fail(r, col, `"${v}" 는 쓸 수 없다. 쓸 수 있는 것: ${allowed.join(', ')}`);
  return v as T;
};

function keyed<T>(rows: Row[], col: string, build: (r: Row) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const r of rows) {
    const id = str(r, col);
    if (id in out) fail(r, col, `"${id}" 가 두 번 나온다`);
    out[id] = build(r);
  }
  return out;
}

const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

const ruleRows = parseCsv('수치');
const RULES = keyed(ruleRows, '열쇠', (r) => num(r, '값'));
const RULE_KEYS = ['hp_base', 'hp_per_vigor', 'hp_per_level', 'mp_base', 'mp_per_mind', 'atk_base', 'atk_per_main', 'def_per_vigor', 'speed_base', 'speed_per_agility', 'speed_bonus_max', 'crit_base', 'crit_per_agility', 'crit_max', 'crit_mult', 'exp_need_base', 'exp_need_power', 'stat_points_per_level', 'run_need_base', 'run_need_per_level', 'weapon_max', 'weapon_slots', 'passive_max', 'passive_slots', 'rerolls', 'pick_timeout', 'dash_cd', 'dash_len', 'dash_invuln', 'dash_mult', 'hit_invuln', 'run_respawn', 'run_regen', 'potion_heal', 'gold_drop_chance', 'potion_drop_chance', 'magnet_range', 'max_gems', 'elite_hp_mult', 'named_elite_hp_mult', 'time_hp_ramp', 'party_hp', 'party_count', 'boss_phase_spawn', 'lose_exp_frac', 'first_clear_rarity', 'clear_rarity', 'forge_base', 'forge_per_tier', 'sell_base', 'sell_per_ilvl', 'bag_max', 'seal_gate', 'under_gate'];
for (const k of RULE_KEYS) if (!(k in RULES)) errors.push(`data/수치.csv: 열쇠 "${k}" 가 없다`);
for (const k of Object.keys(RULES)) if (!RULE_KEYS.includes(k)) errors.push(`data/수치.csv: 모르는 열쇠 "${k}" (게임이 읽지 않는다)`);

const PATTERNS = ['slam', 'burst', 'summon', 'charge'] as const;
const skillRows = parseCsv('요괴기술');
const BOSS_SKILLS = keyed(skillRows, 'id', (r) => {
  oneOf(r, 'id', PATTERNS);
  return clean({ name: str(r, '이름'), windup: optNum(r, '예비동작'), mult: num(r, '배수', 1), count: num(r, '개수', 0), speed: num(r, '탄속', 0), reach: num(r, '거리', 0), rest: optNum(r, '뒤쉼'), desc: str(r, '설명', false) });
});
for (const p of PATTERNS) if (!(p in BOSS_SKILLS)) errors.push(`data/요괴기술.csv: 기술 "${p}" 가 없다`);

const GROUPS = ['층의 요괴', '지상의 우두머리', '군단'] as const;
const GRADES = ['잡졸', '큰 요괴', '우두머리'] as const;
const monsterRows = parseCsv('요괴');
const MONSTER_INFO: Record<string, { group: string; grade: string; exorcism: string; note: string }> = {};
const MONSTERS = keyed(monsterRows, 'id', (r) => {
  const id = str(r, 'id');
  const patterns = list(r, '기술');
  for (const p of patterns) if (!(p in BOSS_SKILLS)) fail(r, '기술', `"${p}" 는 요괴기술.csv 에 없다`);
  const grade = oneOf(r, '등급', GRADES);
  if ((grade === '우두머리') !== patterns.length > 0) fail(r, '기술', '우두머리에게만, 그리고 우두머리에게는 반드시 기술이 있어야 한다');
  MONSTER_INFO[id] = { group: oneOf(r, '갈래', GROUPS), grade, exorcism: str(r, '퇴마', false), note: str(r, '노트', false) };
  return clean({
    name: str(r, '이름'), hp: num(r, '체력'), atk: num(r, '공격'), def: num(r, '방어'), speed: num(r, '속도'), radius: num(r, '몸집'), aggro: num(r, '인식'), range: num(r, '사거리'), windup: num(r, '예비동작'), cooldown: num(r, '재사용'), exp: num(r, '경험'),
    shot: optNum(r, '탄속'), look: str(r, '그림', false), scale: optNum(r, '배율'), hue: optNum(r, '빛깔'), patterns: patterns.length ? patterns : undefined,
  });
});
for (const r of monsterRows) {
  const look = r.cells['그림'];
  if (look && (!MONSTERS[look] || MONSTERS[look].look)) fail(r, '그림', `"${look}" 는 제 그림이 있는 요괴가 아니다`);
  for (const k of ['체력', '속도', '몸집', '재사용']) if (num(r, k, 1) <= 0) fail(r, k, '0 보다 커야 한다');
}

const STAT_COLS: [string, string][] = [['재사용', 'cd'], ['배수', 'mult'], ['범위', 'range'], ['각도', 'arcDeg'], ['탄속', 'speed'], ['개수', 'count'], ['퍼짐', 'spreadDeg'], ['관통', 'pierce'], ['폭발', 'explode'], ['회복', 'heal'], ['연타', 'volleys'], ['연타간격', 'volleyGap'], ['준비', 'windup']];
const stats = (r: Row) => clean(Object.fromEntries(STAT_COLS.map(([ko, en]) => [en, optNum(r, ko)])));
const MODS = ['dmg', 'cd', 'area', 'speed', 'hp', 'regen', 'armor', 'magnet', 'crit', 'exp'] as const;

const passiveRows = parseCsv('심법');
const PASSIVES = keyed(passiveRows, 'id', (r) => clean({ name: str(r, '이름'), desc: str(r, '설명'), key: oneOf(r, '효과', MODS), per: num(r, '단계당'), power: oneOf(r, '셈', ['더하기', '거듭곱']) === '거듭곱' ? true : undefined, extraKey: r.cells['덤효과'] ? oneOf(r, '덤효과', MODS) : undefined, extraPer: optNum(r, '덤단계당') }));

const weaponRows = parseCsv('무공');
const upRows = parseCsv('무공단계');
const WEAPONS = keyed(weaponRows, 'id', (r) => {
  const id = str(r, 'id');
  const evolved = r.cells['합쳐진것'] === '1';
  const ups = upRows.filter((u) => u.cells['id'] === id).sort((a, b) => num(a, '단계') - num(b, '단계'));
  const want = evolved ? 0 : (RULES.weapon_max ?? 6) - 1;
  if (ups.length !== want || ups.some((u, i) => num(u, '단계') !== i + 2)) errors.push(`data/무공단계.csv: "${id}" 의 단계는 2 부터 ${want + 1} 까지 하나씩 있어야 한다(지금 ${ups.map((u) => u.cells['단계']).join(' ') || '없음'})`);
  const withP = str(r, '합심법', false);
  const to = str(r, '합무공', false);
  if (!evolved && (!withP || !to)) fail(r, '합심법', '합쳐지지 않은 무공에는 합심법과 합무공이 있어야 한다');
  if (withP && !PASSIVES[withP]) fail(r, '합심법', `"${withP}" 는 심법.csv 에 없다`);
  return clean({ name: str(r, '이름'), path: oneOf(r, '길', ['검로', '궁로', '주로']), kind: oneOf(r, '갈래', ['arc', 'shot', 'bomb', 'aura', 'orbit', 'rain']), desc: str(r, '설명'), base: stats(r), up: ups.map(stats), evolve: withP && to ? { with: withP, to } : undefined, evolved: evolved ? true : undefined, combo: list(r, '합격').length ? list(r, '합격') : undefined });
});
for (const r of upRows) if (!WEAPONS[r.cells['id']]) fail(r, 'id', `"${r.cells['id']}" 는 무공.csv 에 없다`);
for (const r of weaponRows) {
  const to = r.cells['합무공'];
  if (to && !(WEAPONS[to]?.evolved && WEAPONS[to].kind === r.cells['갈래'])) fail(r, '합무공', `"${to}" 는 같은 갈래의 합쳐진 무공이어야 한다`);
}
const comboKeys = new Set<string>();
for (const r of weaponRows) {
  const volleys = num(r, '연타', 1);
  if (!Number.isInteger(volleys) || volleys < 1) fail(r, '연타', '1 이상의 정수여야 한다');
  if (volleys > 1 && num(r, '연타간격', 0) <= 0) fail(r, '연타간격', '연타가 둘 이상이면 0 보다 커야 한다');
  const parts = list(r, '합격');
  if (parts.length === 0) continue;
  if (r.cells['합쳐진것'] !== '1') fail(r, '합쳐진것', '합격기는 합쳐진 무공이어야 한다(1)');
  if (r.cells['갈래'] === 'orbit') fail(r, '갈래', '합격기는 orbit 이 될 수 없다(도는 무공은 하나만 그린다)');
  if (parts.length !== 2 || parts[0] === parts[1]) fail(r, '합격', '서로 다른 무공 둘을 띄어 적는다');
  for (const id of parts) if (!WEAPONS[id] || WEAPONS[id].evolved) fail(r, '합격', `"${id}" 는 무공.csv 의 합쳐지지 않은 무공이어야 한다`);
  const key = [...parts].sort().join(' ');
  if (comboKeys.has(key)) fail(r, '합격', `"${key}" 의 합격기가 둘이다`);
  comboKeys.add(key);
}
const pairs = weaponRows.map((r) => r.cells['합심법']).filter(Boolean);
for (const id of Object.keys(PASSIVES)) if (pairs.filter((p) => p === id).length !== 1) errors.push(`data/무공.csv: 심법 "${id}" 는 합의 짝이 꼭 하나여야 한다(지금 ${pairs.filter((p) => p === id).length})`);

const classRows = parseCsv('역할');
const CLASS_ROWS = keyed(classRows, 'id', (r) => {
  oneOf(r, 'id', ['blade', 'archer', 'mystic']);
  for (const col of ['첫무공', '둘째무공']) {
    const w = WEAPONS[str(r, col)];
    if (!w || w.evolved) fail(r, col, `"${r.cells[col]}" 는 무공.csv 의 합쳐지지 않은 무공이어야 한다`);
    else if (w.path !== r.cells['길']) fail(r, col, `"${w.name}" 는 ${r.cells['길']} 의 무공이 아니다`);
  }
  const four = (suffix: string) => ({ might: num(r, '근력' + suffix), vigor: num(r, '체력' + suffix), mind: num(r, '영력' + suffix), agility: num(r, '민첩' + suffix) });
  return { name: str(r, '이름'), path: str(r, '길'), main: oneOf(r, '주능력', ['might', 'vigor', 'mind', 'agility']), base: four(''), growth: four('성장'), starter: str(r, '첫무공'), second: str(r, '둘째무공') };
});
for (const c of ['blade', 'archer', 'mystic']) if (!CLASS_ROWS[c]) errors.push(`data/역할.csv: 역할 "${c}" 가 없다`);

const TREE_KEYS = ['dmg', 'hp', 'crit', 'cd', 'area', 'armor', 'regen', 'magnet', 'exp', 'gold', 'dashCd', 'rerolls', 'revives', 'startLv', 'second', 'slots'] as const;
const treeRows = parseCsv('경지');
const TREE = keyed(treeRows, 'id', (r) => {
  const per: Record<string, number> = { [oneOf(r, '효과', TREE_KEYS)]: num(r, '단계당') };
  if (r.cells['덤효과']) per[oneOf(r, '덤효과', TREE_KEYS)] = num(r, '덤단계당');
  return clean({ name: str(r, '이름'), tier: num(r, '층'), col: num(r, '칸'), max: num(r, '끝단계'), req: list(r, '앞마디'), gate: optNum(r, '관문'), per, text: str(r, '설명') });
});
for (const r of treeRows) {
  const node = TREE[r.cells['id']];
  if ((node.req.length === 0) !== (node.tier === 1)) fail(r, '앞마디', '첫 층의 마디만 앞마디가 없다');
  for (const q of node.req) if (!TREE[q] || TREE[q].tier !== node.tier - 1) fail(r, '앞마디', `"${q}" 는 바로 아래 층의 마디가 아니다`);
}

const stageRows = parseCsv('편');
const waveRows = parseCsv('편출현');
const eliteRows = parseCsv('편정예');
const lines = (s: string) => s.split(' / ').map((x) => x.trim()).filter(Boolean);
const STAGES = keyed(stageRows, '편', (r) => {
  const n = str(r, '편');
  const duration = num(r, '시간');
  const bosses = list(r, '우두머리');
  for (const b of bosses) if (!MONSTERS[b]?.patterns) fail(r, '우두머리', `"${b}" 는 요괴.csv 의 우두머리가 아니다`);
  const waves = waveRows.filter((w) => w.cells['편'] === n).map((w) => {
    const types = list(w, '요괴들');
    for (const t of types) if (!MONSTERS[t] || MONSTERS[t].patterns) fail(w, '요괴들', `"${t}" 는 요괴.csv 의 잡졸이나 큰 요괴가 아니다`);
    return { t: num(w, '시각'), types };
  }).sort((a, b) => a.t - b.t);
  if (waves[0]?.t !== 0) errors.push(`data/편출현.csv: ${n}편은 시각 0 의 출현표가 있어야 한다`);
  const elites = eliteRows.filter((e) => e.cells['편'] === n).map((e) => {
    if (!MONSTERS[str(e, '요괴')]) fail(e, '요괴', `"${e.cells['요괴']}" 는 요괴.csv 에 없다`);
    if (num(e, '시각') >= duration) fail(e, '시각', `편의 시간(${duration}초) 안이어야 한다`);
    return { t: num(e, '시각'), type: str(e, '요괴') };
  }).sort((a, b) => a.t - b.t);
  return { title: str(r, '주제'), place: str(r, '땅'), intro: lines(str(r, '여는글')), outro: lines(str(r, '닫는글')), duration, hp: num(r, '체력배수'), atk: num(r, '공격배수'), base: num(r, '시작수'), grow: num(r, '초당증가'), cap: num(r, '최대수'), waves, elites, bosses, exp: num(r, '경험'), gold: num(r, '금화'), tint: str(r, '땅빛') };
});
const stageNums = Object.keys(STAGES).map(Number).sort((a, b) => a - b);
if (stageNums.some((n, i) => n !== i + 1)) errors.push(`data/편.csv: 편은 1 부터 차례로 있어야 한다(지금 ${stageNums.join(' ')})`);
for (const r of [...waveRows, ...eliteRows]) if (!STAGES[r.cells['편']]) fail(r, '편', `"${r.cells['편']}" 편은 편.csv 에 없다`);

const itemRows = parseCsv('아이템');
const ITEM_BASES = Object.values(keyed(itemRows, 'id', (r) => ({ id: str(r, 'id'), slot: oneOf(r, '부위', ['weapon', 'armor', 'charm']), name: str(r, '이름'), group: str(r, '갈래'), atk: num(r, '공격기본'), atkPer: num(r, '공격단계당'), def: num(r, '방어기본'), defPer: num(r, '방어단계당'), options: num(r, '덤옵션') })));
for (const slot of ['weapon', 'armor', 'charm']) if (!ITEM_BASES.some((b) => b.slot === slot)) errors.push(`data/아이템.csv: 부위 "${slot}" 의 물건이 하나도 없다`);
const rarityRows = parseCsv('등급');
const RARITIES = rarityRows.map((r, i) => {
  if (num(r, '등급') !== i) fail(r, '등급', `등급은 0 부터 차례여야 한다(여기는 ${i})`);
  return { name: str(r, '이름'), prefix: r.cells['앞말'] ? r.cells['앞말'] + ' ' : '', chance: num(r, '확률'), power: num(r, '힘배수'), options: num(r, '옵션수'), color: str(r, '빛깔') };
});
const chanceSum = RARITIES.reduce((s, r) => s + r.chance, 0);
if (Math.abs(chanceSum - 1) > 1e-9) errors.push(`data/등급.csv: 확률의 합이 1 이어야 한다(지금 ${chanceSum})`);

const problems = [...new Set(errors)];
if (problems.length) {
  console.log(`CSV 에 고칠 곳이 ${problems.length}군데 있다\n  ` + problems.join('\n  '));
  process.exit(1);
}

const json = (v: unknown) => JSON.stringify(v, null, 2);
const code = `import type { BossPattern, BossSkill, ItemBase, MonsterDef, MonsterInfo, Rarity } from './content.ts';
import type { PassiveDef, StageDef, WeaponDef } from './saga.ts';
import type { TreeNode } from './tree.ts';
import type { ClassId, StatKey, Stats } from '../sim/types.ts';

export const RULES = ${json(RULES)};

export const BOSS_SKILLS: Record<BossPattern, BossSkill> = ${json(BOSS_SKILLS)};

export const MONSTERS: Record<string, MonsterDef> = ${json(MONSTERS)};

export const MONSTER_INFO: Record<string, MonsterInfo> = ${json(MONSTER_INFO)};

export const CLASS_ROWS: Record<ClassId, { name: string; path: string; main: StatKey; base: Stats; growth: Stats; starter: string; second: string }> = ${json(CLASS_ROWS)};

export const PASSIVES: Record<string, PassiveDef> = ${json(PASSIVES)};

export const WEAPONS: Record<string, WeaponDef> = ${json(WEAPONS)};

export const TREE: Record<string, TreeNode> = ${json(TREE)};

export const STAGES: Record<number, StageDef> = ${json(STAGES)};

export const ITEM_BASES: ItemBase[] = ${json(ITEM_BASES)};

export const RARITIES: Rarity[] = ${json(RARITIES)};
`;

const note = (_title: string, body: string) => `---\nkind: 표\n---\n\n이 노트는 data 폴더의 CSV 에서 만들어진다. 여기서 고치지 않는다. CSV 를 고치고 npm run data 를 돌린다.\n\n${body.trim()}\n`;
const table = (head: string[], rows: (string | number | undefined)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map((c) => (c === undefined || c === '' ? ' ' : String(c).replaceAll('|', '/'))).join(' | ')} |`)].join('\n');
const noteNames = new Set<string>();
const collectNotes = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) collectNotes(p);
    else if (name.endsWith('.md')) noteNames.add(name.slice(0, -3));
  }
};
collectNotes(join(ROOT, '세계관'));
const link = (name: string) => (noteNames.has(name) ? `[[${name}]]` : name);
const round = (v: number) => Math.round(v * 100) / 100;

const mName = (id: string) => MONSTERS[id].name;
const whereUsed = (id: string) => stageNums.filter((n) => STAGES[n].bosses.includes(id) || STAGES[n].elites.some((e) => e.type === id) || STAGES[n].waves.some((w) => w.types.includes(id))).map((n) => `${n}편`).join(' ');
const mermaid = ['```mermaid', 'graph LR', '  root(("맞서는 것"))'];
GROUPS.forEach((g, gi) => {
  mermaid.push(`  root --> g${gi}["${g}"]`);
  GRADES.forEach((grade, ri) => {
    const ids = Object.keys(MONSTERS).filter((id) => MONSTER_INFO[id].group === g && MONSTER_INFO[id].grade === grade);
    if (ids.length === 0) return;
    mermaid.push(`  g${gi} --> g${gi}r${ri}("${grade}")`);
    for (const id of ids) mermaid.push(`  g${gi}r${ri} --> ${id}["${mName(id)}"]`);
  });
});
mermaid.push('```');

const perStage = stageNums.map((n) => {
  const st = STAGES[n];
  const types = [...new Set(st.waves.flatMap((w) => w.types))];
  const hpOf = (id: string, mult = 1) => Math.round(MONSTERS[id].hp * st.hp * mult);
  return [`${n}편`, st.place, types.map((t) => `${mName(t)} ${hpOf(t)}~${hpOf(t, 1 + RULES.time_hp_ramp)}`).join(', '), types.map((t) => `${mName(t)} ${round(MONSTERS[t].atk * st.atk)}`).join(', '), st.bosses.map((b) => `${mName(b)} ${hpOf(b)}`).join(', ') || '없음'];
});

const arenaArt = keyed(parseCsv('아레나미술'), '편', (r) => {
  const stage = num(r, '편');
  const kit = str(r, '키트');
  if (!Number.isInteger(stage) || stage < 1 || stage > 10) fail(r, '편', '사가 범위를 벗어났다');
  if (!/^[a-z][a-z0-9_]*$/.test(kit)) fail(r, '키트', '잘못된 키트 식별자');
  const rgb = (col: string) => {
    const raw = str(r, col);
    if (raw.split(',').length !== 3 || raw.split(',').some(n => !/^\\d+$/.test(n) || Number(n) > 255)) fail(r, col, 'RGB 0~255 세 값을 넣는다');
    return raw;
  };
  let clusters: unknown[] = [];
  try {
    const v = JSON.parse(str(r, '군락'));
    if (!Array.isArray(v) || v.some(x => !Array.isArray(x) || x.length !== 6 || !['spawn', 'reserve', 'fixed'].includes(x[0]) || ![x[1], x[2], x[4]].every(Number.isFinite) || !Array.isArray(x[3]) || x[3].some((q: unknown) => !Array.isArray(q) || q.length !== 3 || typeof q[0] !== 'string' || !Number.isFinite(q[1]) || !Number.isFinite(q[2])) || !Array.isArray(x[5]) || x[5].some((q: unknown) => typeof q !== 'string'))) throw new Error();
    clusters = v;
  } catch {
    fail(r, '군락', '군락 배열이 잘못됐다');
  }
  const darkness = num(r, '암도'), density = num(r, '밀도'), playerRadius = num(r, '플레이어조명반경'), fireRadius = num(r, '광원반경');
  if (darkness < 0 || darkness > 1 || density < 0 || density > 1 || playerRadius < 0 || fireRadius < 0) fail(r, '암도', '암도와 반경, 밀도가 범위를 벗어났다');
  return { kit, environment: oneOf(r, '환경', ['outdoor', 'underground']), darkness, playerRadius, ambient: rgb('주변색'), playerColor: rgb('플레이어조명색'), fireColor: rgb('광원색'), fireRadius, density, obstacles: list(r, '장애물변형'), clusters };
});

const outputs: Record<string, string> = {
  'src/data/generated.ts': code,
  'src/client/arena-art-data.ts': "import type { ArenaSettings } from './arena-art.ts';\n\nexport const ARENA_ART_SETTINGS: Record<number, ArenaSettings> = " + JSON.stringify(arenaArt, null, 2) + ';\n',
  '세계관/제작/표/요괴 체계.md': note('요괴 체계', `
## 체계
갈래는 셋이다. ${GROUPS.map(link).join(', ')}. 등급도 셋이다. 잡졸은 떼로 몰려오고, 큰 요괴는 판 중간에 정예로 나오며, 우두머리는 기술을 쓴다.

${mermaid.join('\n')}

## 요괴
${table(['이름', '갈래', '등급', '퇴마', '체력', '공격', '방어', '속도', '경험', '기술', '나오는 편', '줄기'], Object.keys(MONSTERS).map((id) => { const d = MONSTERS[id]; const i = MONSTER_INFO[id]; return [d.name, i.group, i.grade, i.exorcism, d.hp, d.atk, d.def, d.speed, d.exp, (d.patterns ?? []).map((p) => BOSS_SKILLS[p as 'slam'].name).join(', '), whereUsed(id), i.note ? link(i.note) : '']; }))}

체력과 공격은 1편 기준이다. 판에서는 그 편의 배수가 곱해진다.

## 우두머리의 기술
${table(['기술', '예비동작', '피해 배수', '개수', '탄속', '거리', '설명'], Object.values(BOSS_SKILLS).map((s) => [s.name, s.windup ?? '요괴마다', s.mult, s.count || '', s.speed || '', s.reach || '', s.desc]))}

## 편마다 실제 수치
체력은 판의 처음과 끝이다. 시간이 갈수록 오른다.
${table(['편', '싸움터', '잡졸과 큰 요괴의 체력', '공격', '우두머리의 체력'], perStage)}
`),
  '세계관/제작/표/무공과 심법 표.md': note('무공과 심법', `
## 무공
${table(['이름', '길', '갈래', '재사용', '배수', '범위', '개수', '관통', '폭발', '합의 짝', '합치면', '설명'], Object.values(WEAPONS).filter((w) => !w.evolved).map((w) => [w.name, w.path, w.kind, w.base.cd, w.base.mult, w.base.range, w.base.count, w.base.pierce, w.base.explode, w.evolve ? PASSIVES[w.evolve.with].name : '', w.evolve ? WEAPONS[w.evolve.to].name : '', w.desc]))}

## 단계마다 오르는 것
${table(['무공', '2단', '3단', '4단', '5단', '6단'], Object.values(WEAPONS).filter((w) => !w.evolved).map((w) => [w.name, ...w.up.map((u) => Object.entries(u).map(([k, v]) => `${STAT_COLS.find((c) => c[1] === k)?.[0]} ${Number(v) > 0 ? '+' : ''}${v}`).join(', '))]))}

## 합쳐진 무공
${table(['이름', '길', '재사용', '배수', '범위', '개수', '관통', '폭발', '설명'], Object.values(WEAPONS).filter((w) => w.evolved && !w.combo).map((w) => [w.name, w.path, w.base.cd, w.base.mult, w.base.range, w.base.count, w.base.pierce, w.base.explode, w.desc]))}

## 합격기
${table(['이름', '합치는 무공', '갈래', '재사용', '배수', '범위', '개수', '폭발', '연타', '연타간격', '준비', '설명'], Object.values(WEAPONS).filter((w) => w.combo).map((w) => [w.name, (w.combo ?? []).map((id) => WEAPONS[id].name).join(' + '), w.kind, w.base.cd, w.base.mult, w.base.range, w.base.count, w.base.explode, w.base.volleys, w.base.volleyGap, w.base.windup, w.desc]))}

## 심법
${table(['이름', '효과', '단계당', '셈', '덤', '설명'], Object.values(PASSIVES).map((p) => [p.name, p.key, p.per, p.power ? '거듭곱' : '더하기', p.extraKey ? `${p.extraKey} ${p.extraPer}` : '', p.desc]))}

## 역할
${table(['역할', '길', '주능력', '근력', '체력', '영력', '민첩', '레벨마다', '첫 무공', '둘째 무공'], Object.values(CLASS_ROWS).map((c) => [c.name, c.path, c.main, c.base.might, c.base.vigor, c.base.mind, c.base.agility, `${c.growth.might}/${c.growth.vigor}/${c.growth.mind}/${c.growth.agility}`, WEAPONS[c.starter].name, WEAPONS[c.second].name]))}
`),
  '세계관/제작/표/경지 표.md': note('경지', `
${table(['층', '이름', '끝 단계', '앞 마디', '관문', '효과', '설명'], Object.values(TREE).sort((a, b) => a.tier - b.tier || a.col - b.col).map((n) => [n.tier, n.name, n.max, n.req.map((q) => TREE[q].name).join(' 또는 '), n.gate ? `${n.gate}편` : '', Object.entries(n.per).map(([k, v]) => `${k} ${v}`).join(', '), n.text]))}

다 익히는 데 드는 수련점은 ${Object.values(TREE).reduce((s, n) => s + n.max, 0)}점이다.
`),
  '세계관/제작/표/편 표.md': note('편', `
${table(['편', '주제', '땅', '시간(초)', '체력 배수', '공격 배수', '요괴 수', '우두머리', '경험', '금화'], stageNums.map((n) => { const s = STAGES[n]; return [n, s.title, link(s.place), s.duration, s.hp, s.atk, `${s.base}에서 ${s.cap}까지`, s.bosses.map(mName).join(', ') || '끝까지 버틴다', s.exp, s.gold]; }))}

## 출현
${table(['편', '시각(초)', '나오는 요괴'], stageNums.flatMap((n) => STAGES[n].waves.map((w) => [n, w.t, w.types.map(mName).join(', ')])))}

## 정예
${table(['편', '시각(초)', '요괴'], stageNums.flatMap((n) => STAGES[n].elites.map((e) => [n, e.t, mName(e.type)])))}
`),
  '세계관/제작/표/아이템 표.md': note('아이템', `
## 물건
${table(['이름', '부위', '갈래', '공격', '방어', '덤 옵션'], ITEM_BASES.map((b) => [b.name, b.slot, b.group, b.atk || b.atkPer ? `${b.atk} + 힘 x ${b.atkPer}` : '', b.def || b.defPer ? `${b.def} + 힘 x ${b.defPer}` : '', b.options || '']))}

힘 = 물건의 단계 x 등급의 힘 배수. 물건의 단계는 그 물건이 나온 편이다.

## 등급
${table(['등급', '이름', '확률', '힘 배수', '옵션 수'], RARITIES.map((r, i) => [i, r.name, `${round(r.chance * 100)}%`, r.power, r.options]))}
`),
  '세계관/제작/표/그림 자리.md': note('그림 자리', `
그린 그림을 아래 이름으로 public/assets 폴더에 넣으면 게임이 임시 그림 대신 그것을 쓴다. 서버를 끄지 않고 브라우저만 새로 고친다. 배경이 투명한 PNG 다. 어느 것이 들어 있고 어느 것이 비었는지는 npm run art 가 보여 준다. 규격은 docs 폴더의 에셋제작지시서를 따른다.

## 인물과 요괴
발이 그림 맨 아래 가운데에 오게, 오른쪽을 보는 모습으로 그린다. 높이는 칸 수이고 한 칸이 48픽셀이다.
${table(['파일', '무엇', '높이(칸)', '지금 쓰는 임시 그림'], [...Object.entries(CLASS_ROWS).map(([id, c]) => [`${id}.png`, c.name, 1.5, '코드로 그린 그림 또는 8방향 그림']), ...Object.entries(MONSTERS).map(([id, d]) => [`${id}.png`, d.name, round(({ imp: 1.1, hound: 0.9, wraith: 1.5, ogre: 2, serpent: 2.4 } as Record<string, number>)[d.look || id] * (d.scale ?? 1)), d.look ? `${MONSTERS[d.look].name} 그림을 키우고 빛깔을 바꾼 것` : '코드로 그린 그림'])])}

## 무공과 심법의 아이콘
정사각형이다. 레벨업 카드와 판의 아래쪽 칸에 나온다. skill 폴더에 넣는다.
${table(['파일', '무엇', '갈래'], [...Object.entries(WEAPONS).map(([id, w]) => [`skill/${id}.png`, w.name, w.combo ? '합격기' : w.evolved ? '합쳐진 무공' : `${w.path}의 무공`]), ...Object.entries(PASSIVES).map(([id, p]) => [`skill/${id}.png`, p.name, '심법'])])}

## 경지의 아이콘
정사각형이다. 경지 창의 마디 바탕에 깔린다. tree 폴더에 넣는다.
${table(['파일', '무엇', '층'], Object.entries(TREE).map(([id, n]) => [`tree/${id}.png`, n.name, n.tier]))}

## 지도
가로 860, 세로 540 의 비율이다. 땅의 표시와 길은 게임이 그 위에 그린다. 땅의 자리는 src/data/atlas.ts 에 있다.
${table(['파일', '무엇'], [['map_up.png', '땅 위'], ['map_down.png', '땅 아래']])}
`),
  '세계관/제작/표/수치 표.md': note('수치', `
${table(['갈래', '열쇠', '값', '설명'], ruleRows.map((r) => [r.cells['갈래'], r.cells['열쇠'], r.cells['값'], r.cells['설명']]))}
`),
};

const stale = Object.entries(outputs).filter(([path, text]) => !existsSync(join(ROOT, path)) || readFileSync(join(ROOT, path), 'utf8') !== text).map(([path]) => path);
if (process.argv.includes('--check')) {
  if (stale.length) {
    console.log('CSV 와 어긋난 파일(npm run data 로 다시 만든다):\n  ' + stale.join('\n  '));
    process.exit(1);
  }
} else {
  for (const path of stale) {
    mkdirSync(dirname(join(ROOT, path)), { recursive: true });
    writeFileSync(join(ROOT, path), outputs[path]);
  }
  console.log(stale.length ? `만든 파일 ${stale.length}개\n  ` + stale.join('\n  ') : 'CSV 와 이미 같다');
}

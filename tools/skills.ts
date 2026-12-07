// 세계관/체계/<인물>의 스킬과 경공.md 의 표(기획안)와 data/스킬.csv(수치 원본)를 잇는다.
//   node tools/skills.ts --import   노트의 표를 읽어 data/스킬.csv 를 새로 만든다(수치 열은 문장에서 읽어 낸다). 이미 있으면 덮어쓴다.
//   node tools/skills.ts --check    노트와 CSV 가 어긋나는 곳을 말한다(어긋나면 종료 코드 1)
//   node tools/skills.ts            갈래별 개수와 수치의 범위를 보여 준다
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NOTES = join(ROOT, '세계관', '체계');
const CSV = join(ROOT, 'data', '스킬.csv');
const SUFFIX = '의 스킬과 경공.md';

type Entry = { who: string; kind: string; group: string; name: string; when: string; effect: string; cost: number; cooldown: number; line: number };

export const NUMBER_COLUMNS = ['사거리m', '범위m', '이동m', '피해%', '지속초', '준비초', '대상수', '회복%', '감속%', '속도%', '피해감소%', '피해증가%'] as const;
type NumberColumn = (typeof NUMBER_COLUMNS)[number];
const HEAD = ['인물', '구분', '묶음', '이름', '내력', '재사용초', ...NUMBER_COLUMNS, '자원', '그밖의수치', '발동조건', '효과'];

function readNotes(): Entry[] {
  const out: Entry[] = [];
  for (const file of readdirSync(NOTES).filter((f) => f.endsWith(SUFFIX)).sort()) {
    const who = file.slice(0, -SUFFIX.length);
    let kind = '';
    let group = '';
    readFileSync(join(NOTES, file), 'utf8').split(/\r?\n/).forEach((text, i) => {
      if (text.startsWith('## ')) kind = text.slice(3).trim();
      else if (text.startsWith('### ')) group = text.slice(4).trim();
      else if (text.startsWith('|') && !text.startsWith('|---')) {
        const cells = text.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (cells[0] === '이름' || cells.length !== 4) return;
        const m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(cells[3]);
        if (!m) throw new Error(`${file} ${i + 1}행: 마지막 칸이 "내력 / 재사용" 꼴이 아니다 "${cells[3]}"`);
        out.push({ who, kind, group, name: cells[0], when: cells[1], effect: cells[2], cost: Number(m[1]), cooldown: Number(m[2]), line: i + 1 });
      }
    });
  }
  return out;
}

const RESOURCES: [string, RegExp][] = [['갈무리', /갈무리/], ['별점', /별점/], ['혼', /혼 [한두세]? ?칸|궤의|궤에|궤가/], ['검흔', /검흔|반월흔|서리금/], ['부적', /부적/], ['정화진', /정화진/]];

function readNumbers(e: Entry): { cols: Partial<Record<NumberColumn, number>>; rest: string[]; resources: string[] } {
  const cols: Partial<Record<NumberColumn, number>> = {};
  const rest: string[] = [];
  const put = (col: NumberColumn, v: number, label: string) => {
    if (cols[col] === undefined) cols[col] = v;
    else rest.push(label);
  };
  const scan = (text: string, inCondition: boolean) => {
    for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(m|%|초|마리|명|개|겹|번|장|칸)/g)) {
      const v = Number(m[1]);
      const unit = m[2];
      const at = m.index ?? 0;
      const before = text.slice(Math.max(0, at - 14), at);
      const after = text.slice(at + m[0].length, at + m[0].length + 16);
      const label = `${m[1]}${unit}`;
      if (unit === 'm') {
        if (/^\s*더/.test(after)) rest.push(label + ' 더');
        else if (/반경|둘레|원\s*$|폭\s*$|너비/.test(before) || /^\s*(원|안의 모든|반경)/.test(after)) put('범위m', v, label);
        else if (/이동|전진|물러|건너|건넌|뛰|도약|미끄러|달려|옮|내려|올라|돌아|걸음|걸어|걷|밟/.test(after) || (e.kind === '경공' && !inCondition && /최대\s*$/.test(before))) put('이동m', v, label);
        else if (e.kind === '경공' && !inCondition && /^까지/.test(after)) put('이동m', v, label);
        else if (inCondition) put('사거리m', v, label);
        else if (e.kind === '경공' && /^\s*(까지|를|을|\s)/.test(after) && /이동|전진|간다|선다|착지/.test(text)) put('이동m', v, label);
        else put('범위m', v, label);
      } else if (unit === '%') {
        if (/체력\s*$/.test(before) && /^\s*(이하|이상|아래|미만)/.test(after)) rest.push(`체력 ${label} ${after.trim().slice(0, 2)}`);
        else if (/회복|돌려|채워|낫/.test(after) || /회복\s*$|체력의\s*$/.test(before)) put('회복%', v, label);
        else if (/속도\s*$/.test(before) || /^\s*(빨라|빠르)/.test(after)) put('속도%', v, label);
        else if (/늦|느려|감속/.test(after)) put('감속%', v, label);
        else if (/줄|덜|막/.test(after)) put('피해감소%', v, label);
        else if (/높|올|더/.test(after)) put('피해증가%', v, label);
        else put('피해%', v, label);
      } else if (unit === '초') {
        if (inCondition || /기다|모은|모아|멈춘|멈추|납검해|듣는/.test(after)) put('준비초', v, label);
        else put('지속초', v, label);
      } else if (unit === '마리' || unit === '명') put('대상수', v, label);
      else rest.push(label);
    }
  };
  scan(e.when, true);
  scan(e.effect, false);
  const COUNT_WORDS = ['하나', '둘', '셋', '넷', '다섯', '여섯'];
  const many = /(하나|둘|셋|넷|다섯|여섯)까지/.exec(e.effect);
  if (many && cols['대상수'] === undefined) cols['대상수'] = COUNT_WORDS.indexOf(many[1]) + 1;
  const all = e.when + ' ' + e.effect;
  return { cols, rest, resources: RESOURCES.filter(([, re]) => re.test(all)).map(([name]) => name) };
}

const cell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
};

function parseCsv(text: string): Record<string, string>[] {
  const table: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cur);
      table.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  if (cur !== '' || row.length) {
    row.push(cur);
    table.push(row);
  }
  const head = table[0];
  return table.slice(1).filter((r) => r.some((c) => c.trim() !== '')).map((r) => Object.fromEntries(head.map((h, k) => [h.trim(), (r[k] ?? '').trim()])));
}

const keyOf = (who: string, kind: string, name: string) => `${who} / ${kind} / ${name}`;

export function checkSkills(): string[] {
  if (!existsSync(CSV)) return ['data/스킬.csv 가 없다. node tools/skills.ts --import'];
  const notes = new Map(readNotes().map((e) => [keyOf(e.who, e.kind, e.name), e]));
  const rows = parseCsv(readFileSync(CSV, 'utf8'));
  const bad: string[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const key = keyOf(r['인물'], r['구분'], r['이름']);
    const where = `data/스킬.csv ${i + 2}행 ${r['이름']}`;
    if (seen.has(key)) bad.push(`${where}: 같은 이름이 두 번 나온다`);
    seen.add(key);
    const e = notes.get(key);
    if (!e) return void bad.push(`${where}: ${r['인물']}의 노트 "${r['구분']}" 표에 없다`);
    if (Number(r['내력']) !== e.cost || Number(r['재사용초']) !== e.cooldown) bad.push(`${where}: 내력/재사용이 노트(${e.cost} / ${e.cooldown})와 다르다(${r['내력']} / ${r['재사용초']})`);
    const prose = e.when + ' ' + e.effect;
    const inProse = new Set([...prose.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])));
    ['하나', '둘', '셋', '넷', '다섯', '여섯'].forEach((word, k) => {
      if (prose.includes(word)) inProse.add(k + 1);
    });
    for (const col of NUMBER_COLUMNS) {
      if (r[col] === '') continue;
      const v = Number(r[col]);
      if (!Number.isFinite(v)) bad.push(`${where} '${col}': 숫자가 아니다 "${r[col]}"`);
      else if (!inProse.has(v)) bad.push(`${where} '${col}': ${v} 이(가) 노트의 글에 없다. 노트의 문장도 함께 고친다(${e.who}의 스킬과 경공.md ${e.line}행)`);
    }
  });
  for (const [key, e] of notes) if (!seen.has(key)) bad.push(`${e.who}의 스킬과 경공.md ${e.line}행 ${e.name}: data/스킬.csv 에 없다`);
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const entries = readNotes();
  if (process.argv.includes('--import')) {
    const lines = entries.map((e) => {
      const n = readNumbers(e);
      return [e.who, e.kind, e.group, e.name, e.cost, e.cooldown, ...NUMBER_COLUMNS.map((c) => n.cols[c]), n.resources.join(' '), n.rest.join(' '), e.when, e.effect];
    });
    writeFileSync(CSV, '﻿' + [HEAD, ...lines].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n');
    console.log(`data/스킬.csv 에 ${lines.length}줄을 썼다`);
  } else if (process.argv.includes('--check')) {
    const bad = checkSkills();
    console.log(bad.length ? `노트와 CSV 가 어긋난 곳 ${bad.length}군데\n  ` + bad.join('\n  ') : '노트와 data/스킬.csv 가 맞는다');
    if (bad.length) process.exit(1);
  } else {
    const rows = parseCsv(readFileSync(CSV, 'utf8'));
    const count = new Map<string, number>();
    for (const r of rows) count.set(`${r['인물']} ${r['구분']}`, (count.get(`${r['인물']} ${r['구분']}`) ?? 0) + 1);
    console.log(`모두 ${rows.length}종`);
    for (const [k, v] of count) console.log(`  ${k}  ${v}`);
    for (const col of ['내력', '재사용초', ...NUMBER_COLUMNS]) {
      const vals = rows.map((r) => r[col]).filter((v) => v !== '').map(Number);
      if (vals.length) console.log(`  ${col.padEnd(8)} ${String(vals.length).padStart(3)}종에 있음, ${Math.min(...vals)} ~ ${Math.max(...vals)}`);
    }
  }
}

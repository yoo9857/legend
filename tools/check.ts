// 규칙 검사. 글로만 적어 둔 규칙은 어겨도 아무 일도 일어나지 않으므로, 지킬 규칙은 여기서 실패하게 만든다.
// CLAUDE.md 의 규칙표가 가리키는 `check:이름` 은 모두 이 파일에 있어야 하고, 이 파일의 검사는 모두 그 표에 있어야 한다.
//   node tools/check.ts
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MONSTERS } from '../src/data/content.ts';
import { PASSIVES, STAGES, WEAPONS } from '../src/data/saga.ts';
import { PLACES, REGION_LABELS } from '../src/data/atlas.ts';
import { TIER_NAMES, TREE } from '../src/data/tree.ts';
import { checkSkills } from './skills.ts';
import { codeFiles, forbiddenComments, repoPath } from './comments.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VAULT = join(ROOT, '세계관');
const TEXT = new Set(['.ts', '.html', '.md', '.txt', '.json', '.py', '.mjs', '.css', '.svg']);

function walk(dir: string, skip: (name: string) => boolean = () => false): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.git') || skip(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, skip));
    else out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(ROOT, p).replaceAll('\\', '/');
const read = (p: string) => readFileSync(p, 'utf8');
const textFiles = (dir: string) => walk(join(ROOT, dir)).filter((p) => TEXT.has(extname(p).toLowerCase()));

const LINE_BREAK = /\r?\n/;

type Check = { why: string; run: () => string[] };

const notes = walk(VAULT, (n) => n === '.obsidian').filter((p) => p.endsWith('.md'));
const noteNames = new Set(notes.map((p) => basename(p, '.md')));

const checks: Record<string, Check> = {
  layers: {
    why: '규칙(sim, data, shared)은 화면, 네트워크, 파일을 모른다. 그래야 서버와 화면이 같은 규칙을 쓰고 무인 시험이 된다.',
    run: () => {
      const bad: string[] = [];
      for (const dir of ['src/sim', 'src/data', 'src/shared']) {
        for (const p of textFiles(dir)) {
          read(p).split('\n').forEach((line, i) => {
            const m = /from '([^']+)'/.exec(line);
            if (m && (/^node:/.test(m[1]) || /\/(client|net|bot)\//.test(m[1]))) bad.push(`${rel(p)}:${i + 1} 가 ${m[1]} 을 가져옴`);
            if (/\b(document|window|localStorage)\./.test(line)) bad.push(`${rel(p)}:${i + 1} 가 브라우저 전역을 씀`);
          });
        }
      }
      return bad;
    },
  },
  determinism: {
    why: '같은 시드와 같은 조작이면 결과가 같아야 한다. 규칙 안에서는 시드 난수(Rng)와 틱 시간만 쓴다.',
    run: () => {
      const bad: string[] = [];
      for (const dir of ['src/sim', 'src/data']) {
        for (const p of textFiles(dir)) {
          read(p).split('\n').forEach((line, i) => {
            if (/Math\.random|Date\.now|performance\.now|new Date\(/.test(line)) bad.push(`${rel(p)}:${i + 1} ${line.trim().slice(0, 60)}`);
          });
        }
      }
      return bad;
    },
  },
  'old-names': {
    why: '옛 자료의 이름은 세계관/이름 대조.md 오른쪽에만 둔다. 게임, 그림, 다른 노트에는 넣지 않는다.',
    run: () => {
      const table = read(join(VAULT, '이름 대조.md'));
      const old = [...table.matchAll(/^\[\[[^\]]+\]\] ← (.+)$/gm)].map((m) => m[1].trim());
      if (old.length < 20) return [`이름 대조.md 에서 옛 이름을 ${old.length}개밖에 읽지 못함`];
      const bad: string[] = [];
      const files = [...textFiles('src'), ...textFiles('public'), ...textFiles('docs'), ...textFiles('test'), ...notes.filter((p) => basename(p) !== '이름 대조.md'), join(ROOT, 'CLAUDE.md')];
      for (const p of files) {
        const text = read(p);
        for (const name of old) if (text.includes(name)) bad.push(`${rel(p)} 에 옛 이름 "${name}"`);
      }
      return bad;
    },
  },
  'source-assets': {
    why: '옛 게임에서 푼 자료(assets/)는 참고용이다. 게임이 읽는 것은 public/ 뿐이고, 거기에는 직접 만든 것만 둔다.',
    run: () => {
      const bad: string[] = [];
      for (const p of [...textFiles('src'), join(ROOT, 'public/index.html')]) {
        read(p).split('\n').forEach((line, i) => {
          if (/['"`](\.\.\/)+assets\/|['"`]\/?assets\/(소리|맵|타일|글)/.test(line)) bad.push(`${rel(p)}:${i + 1} 가 참고 자료 폴더를 읽음`);
        });
      }
      const allowed = new Set(['.png', '.jpg', '.txt', '.html']);
      for (const p of walk(join(ROOT, 'public'))) if (!allowed.has(extname(p).toLowerCase())) bad.push(`${rel(p)}: public 에 둘 수 없는 종류`);
      return bad;
    },
  },
  'lore-names': {
    why: '게임에 나오는 이름은 세계관 보관함에 뿌리가 있어야 한다. 노트가 있거나 노트 글에 나와야 하고, 게임에서만 쓰는 이름은 세계관/체계/사가.md 에 적는다.',
    run: () => {
      const saga = read(join(VAULT, '체계', '사가.md'));
      const vault = notes.map(read).join('\n');
      const known = (name: string) => noteNames.has(name) || vault.includes(name);
      const bad: string[] = [];
      for (const n of Object.keys(STAGES)) {
        const st = STAGES[Number(n)];
        if (!known(st.place)) bad.push(`${n}편의 땅 "${st.place}"`);
        if (!saga.includes(st.title)) bad.push(`${n}편의 주제 "${st.title}" 가 사가.md 에 없음`);
      }
      for (const [id, d] of Object.entries(MONSTERS)) if (!known(d.name)) bad.push(`요괴 ${id} "${d.name}"`);
      for (const [id, d] of Object.entries(WEAPONS)) if (!known(d.name)) bad.push(`무공 ${id} "${d.name}"`);
      for (const [id, d] of Object.entries(PASSIVES)) if (!known(d.name)) bad.push(`심법 ${id} "${d.name}"`);
      for (const [id, d] of Object.entries(TREE)) if (!known(d.name)) bad.push(`경지 ${id} "${d.name}"`);
      for (const name of TIER_NAMES.filter(Boolean)) if (!known(name)) bad.push(`경지의 층 "${name}"`);
      for (const p of PLACES) if (!known(p.name)) bad.push(`지도의 땅 "${p.name}"`);
      for (const r of REGION_LABELS) if (!noteNames.has(r.text)) bad.push(`지도의 갈래 "${r.text}"`);
      return bad;
    },
  },
  'vault-links': {
    why: '보관함의 [[링크]]는 모두 있는 노트를 가리킨다. 끊긴 링크는 이름이 바뀌었거나 지워졌다는 뜻이다.',
    run: () => {
      const bad: string[] = [];
      const files = new Set(walk(VAULT, (n) => n === '.obsidian').map((p) => basename(p)));
      for (const p of notes) {
        for (const m of read(p).matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) {
          const target = m[1].trim();
          if (!noteNames.has(target) && !files.has(target)) bad.push(`${rel(p)} → [[${target}]]`);
        }
      }
      return bad;
    },
  },
  'data-fresh': {
    why: '수치와 이름의 원본은 data 폴더의 CSV 다. CSV 를 고쳤으면 npm run data 로 게임 표와 옵시디언 표를 다시 만든다. 만들어진 파일을 손으로 고치지 않는다.',
    run: () => {
      const r = spawnSync(process.execPath, [join(ROOT, 'tools/build-data.ts'), '--check'], { encoding: 'utf8' });
      return r.status === 0 ? [] : r.stdout.trim().split(/\r?\n/);
    },
  },
  'skill-notes': {
    why: '스킬과 경공 180종의 수치 원본은 data/스킬.csv 이고, 글은 인물별 노트에 있다. 이름, 내력, 재사용이 같아야 하고, CSV 의 수치는 노트의 문장에도 있어야 한다.',
    run: () => checkSkills(),
  },
  'no-legacy': {
    why: '게임의 방식은 하나다(마을 거점 + 열 편). 예전 방식의 무작위 던전, 출구, 귀환, 지하 몇 층이 다시 들어오면 헷갈린다.',
    run: () => {
      const bad: string[] = [];
      const words = /generateMap|recallToVillage|exitOpen|checkExit|spawnTable|guardianOf|--classic|--dungeon|지하 \$\{|'recall'|w\.saga|snap\.saga/;
      for (const p of [...textFiles('src'), ...textFiles('tools'), join(ROOT, 'public/index.html')]) {
        if (p === fileURLToPath(import.meta.url)) continue;
        read(p).split(LINE_BREAK).forEach((line, i) => {
          if (words.test(line)) bad.push(`${repoPath(p)}:${i + 1} ${line.trim().slice(0, 70)}`);
        });
      }
      return bad;
    },
  },
  'no-comments': {
    why: '주석은 쓰지 않는다. 설명이 필요하면 이름을 바꾸거나 구조를 고치고, 두루 걸친 약속은 CLAUDE.md 에 적는다. 실행 도구 맨 위의 사용법만 남긴다. 지우려면 node tools/comments.ts --strip',
    run: () => codeFiles().flatMap((p) => forbiddenComments(repoPath(p), read(p)).map((c) => `${repoPath(p)}:${c.line} ${c.text.slice(0, 50)}`)),
  },
  'rule-table': {
    why: '규칙마다 그것을 지키게 하는 장치가 있다. 표에만 있고 장치가 없는 규칙, 장치만 있고 표에 없는 규칙을 남기지 않는다.',
    run: () => {
      const doc = read(join(ROOT, 'CLAUDE.md'));
      const cited = new Set([...doc.matchAll(/`check:([a-z-]+)`/g)].map((m) => m[1]));
      const bad: string[] = [];
      for (const id of cited) if (!checks[id]) bad.push(`CLAUDE.md 가 없는 검사 check:${id} 를 가리킴`);
      for (const id of Object.keys(checks)) if (!cited.has(id)) bad.push(`검사 ${id} 가 CLAUDE.md 규칙표에 없음`);
      for (const m of doc.matchAll(/`test:([^`]+)`/g)) {
        const tests = ['test/sim.test.ts', 'test/saga.test.ts', 'test/fuzz.test.ts'].map((f) => read(join(ROOT, f))).join('\n');
        if (!tests.includes(`test('${m[1]}`)) bad.push(`CLAUDE.md 가 없는 테스트 "${m[1]}" 를 가리킴`);
      }
      return bad;
    },
  },
};

let failed = 0;
for (const [id, c] of Object.entries(checks)) {
  const bad = c.run();
  if (bad.length === 0) {
    console.log(`통과  ${id}`);
    continue;
  }
  failed++;
  console.log(`실패  ${id} — ${c.why}`);
  for (const line of bad.slice(0, 25)) console.log(`        ${line}`);
  if (bad.length > 25) console.log(`        ... 외 ${bad.length - 25}건`);
}
if (failed) {
  console.log(`\n규칙 검사 ${failed}개 실패`);
  process.exit(1);
}
console.log('\n규칙 검사 모두 통과');

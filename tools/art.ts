// 그린 그림이 어디까지 들어왔는지 본다. 이름의 목록은 세계관/제작/표/그림 자리.md 와 같다.
//   node tools/art.ts
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASSES, MONSTERS } from '../src/data/content.ts';
import { PASSIVES, WEAPONS } from '../src/data/saga.ts';
import { TREE } from '../src/data/tree.ts';

const DIR = join(fileURLToPath(new URL('..', import.meta.url)), 'public', 'assets');
const groups: [string, [string, string][]][] = [
  ['인물', Object.entries(CLASSES).map(([id, c]) => [`${id}.png`, c.name])],
  ['요괴', Object.entries(MONSTERS).map(([id, d]) => [`${id}.png`, d.name])],
  ['무공 아이콘', Object.entries(WEAPONS).map(([id, w]) => [`skill/${id}.png`, w.name])],
  ['심법 아이콘', Object.entries(PASSIVES).map(([id, p]) => [`skill/${id}.png`, p.name])],
  ['경지 아이콘', Object.entries(TREE).map(([id, n]) => [`tree/${id}.png`, n.name])],
  ['지도', [['map_up.png', '땅 위'], ['map_down.png', '땅 아래']]],
];
let have = 0;
let total = 0;
for (const [title, files] of groups) {
  const done = files.filter(([f]) => existsSync(join(DIR, f)) || (title === '인물' && existsSync(join(DIR, f.replace('.png', ''), 'idle_0_00.png'))));
  have += done.length;
  total += files.length;
  console.log(`${title}  ${done.length} / ${files.length}`);
  const missing = files.filter((f) => !done.includes(f));
  if (missing.length) console.log('  비어 있음: ' + missing.map(([f, name]) => `${name}(${f})`).join(', '));
}
console.log(`\n모두 ${have} / ${total}. 넣는 곳: public/assets`);

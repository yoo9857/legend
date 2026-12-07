import { MONSTERS } from '../data/content.ts';
import { ATLAS_H, ATLAS_W, KIND_NAMES, LAYER_NAMES, PLACES, REGION_LABELS, ROUTES, UNDER_GATE } from '../data/atlas.ts';
import type { Layer, Place } from '../data/atlas.ts';
import { STAGES, STAGE_COUNT } from '../data/saga.ts';
import { SEAL_GATE, TIER_NAMES, TREE, TREE_COLUMNS, learnBlock, nodeText } from '../data/tree.ts';
import type { GameClient } from '../net/client.ts';
import { loadedIcon, preloadIcons } from './icons.ts';
import type { ClassId } from '../sim/types.ts';
import type { Snapshot } from '../sim/world.ts';

type Source = { client: () => GameClient | undefined; snap: () => Snapshot | undefined };

const SVG = 'http://www.w3.org/2000/svg';
const TREE_W = 640;
const TREE_H = 610;
const nodeX = (col: number) => 95 + col * 150;
const nodeY = (tier: number) => TREE_H - 62 - (tier - 1) * 98;

const el = (id: string) => document.getElementById(id) as HTMLElement;

function add<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  parent.appendChild(n);
  return n;
}

function svg(parent: Element, tag: string, attrs: Record<string, string | number>, text = ''): SVGElement {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text) n.textContent = text;
  parent.appendChild(n);
  return n;
}

export function createOverlays(source: Source) {
  preloadIcons('tree', Object.keys(TREE));
  preloadIcons('map', ['up', 'down']);
  preloadIcons('atlas', [...new Set(PLACES.map((p) => p.kind))]);
  preloadIcons('misc', ['compass']);
  const treeBox = el('tree');
  const mapBox = el('atlas');
  let treeOpen = false;
  let treeKey = '';
  let treeFocus = 'gam';
  let mapOpen = false;
  let mapKey = '';
  let mapLayer: Layer = 'up';
  let mapFocus = '서관진';

  const state = () => {
    const client = source.client();
    const snap = source.snap();
    const you = client?.you;
    const me = snap?.players.find((p) => p.id === client?.id);
    return client && snap && you && me ? { client, snap, you, me } : undefined;
  };

  const BLOCK_TEXT: Record<string, string> = {
    '': '눌러서 익힌다 · 수련점 1',
    run: '판 안에서는 볼 수만 있다. 마을에서 익힌다',
    max: '끝까지 익혔다',
    points: '수련점이 모자라다',
    gate: `${SEAL_GATE}편을 넘겨야 오른다`,
  };

  function renderTree(): void {
    const s = state();
    treeBox.style.display = treeOpen && s ? 'flex' : 'none';
    if (!treeOpen || !s) return;
    const inRun = !!s.snap.run;
    const key = JSON.stringify([s.you.tree, s.you.points, s.you.cleared, inRun, treeFocus]);
    if (key === treeKey) return;
    treeKey = key;
    const tree = s.you.tree as Record<string, number>;
    const blockOf = (id: string) => learnBlock(id, tree, s.you.points, s.you.cleared, inRun);

    treeBox.textContent = '';
    const panel = add(treeBox, 'div', 'panel');
    const head = add(panel, 'header');
    add(head, 'h2', '', '경지');
    add(head, 'span', 'pts' + (s.you.points > 0 ? ' has' : ''), `수련점 ${s.you.points}`);
    const reset = add(head, 'button', '', '모두 되돌린다');
    reset.disabled = inRun || Object.keys(tree).length === 0;
    reset.addEventListener('click', () => s.client.resetTree());
    add(head, 'button', '', '닫기 (K)').addEventListener('click', toggleTree);

    const body = add(panel, 'div', 'body');
    const canvas = add(body, 'div', 'canvas');
    canvas.style.width = TREE_W + 'px';
    canvas.style.height = TREE_H + 'px';
    for (let tier = 1; tier < TIER_NAMES.length; tier++) {
      const band = add(canvas, 'div', 'tier' + (tier % 2 ? ' odd' : ''));
      band.style.top = nodeY(tier) - 49 + 'px';
      add(band, 'span', '', TIER_NAMES[tier]);
    }
    const lines = svg(canvas, 'svg', { width: TREE_W, height: TREE_H });
    for (const [id, node] of Object.entries(TREE)) {
      for (const req of node.req) {
        const from = TREE[req];
        const lit = (tree[req] ?? 0) > 0;
        svg(lines, 'line', { x1: nodeX(from.col), y1: nodeY(from.tier), x2: nodeX(node.col), y2: nodeY(node.tier), class: lit && (tree[id] ?? 0) > 0 ? 'on' : lit ? 'ready' : '' });
      }
    }
    for (const [id, node] of Object.entries(TREE)) {
      const rank = tree[id] ?? 0;
      const block = blockOf(id);
      const status = rank >= node.max ? 'max' : block === '' ? 'open' : rank > 0 ? 'on' : 'lock';
      const btn = add(canvas, 'button', `tnode ${status}${id === treeFocus ? ' focus' : ''}${node.tier === 6 ? ' seal' : ''}`);
      btn.style.left = nodeX(node.col) + 'px';
      btn.style.top = nodeY(node.tier) + 'px';
      const pic = loadedIcon('tree', id);
      if (pic) {
        btn.classList.add('pic');
        btn.style.background = `linear-gradient(rgba(20,17,27,.6), rgba(20,17,27,.6)), url(${pic.src}) center / cover`;
      }
      add(btn, 'b', '', node.name);
      add(btn, 'em', '', '●'.repeat(rank) + '○'.repeat(node.max - rank));
      const focus = () => {
        if (treeFocus === id) return;
        treeFocus = id;
        renderTree();
      };
      btn.addEventListener('mouseenter', focus);
      btn.addEventListener('focus', focus);
      btn.addEventListener('click', () => {
        treeFocus = id;
        if (blockOf(id) === '') s.client.learn(id);
        else {
          btn.classList.remove('shake');
          void btn.offsetWidth;
          btn.classList.add('shake');
        }
      });
    }

    const node = TREE[treeFocus];
    const rank = tree[treeFocus] ?? 0;
    const block = blockOf(treeFocus);
    const detail = add(body, 'aside', 'detail');
    add(detail, 'i', '', `${TIER_NAMES[node.tier]}${Number.isInteger(node.col) ? ' · ' + TREE_COLUMNS[node.col] : ''}`);
    add(detail, 'h3', '', node.name);
    add(detail, 'em', '', '●'.repeat(rank) + '○'.repeat(node.max - rank) + `  ${rank} / ${node.max}`);
    add(detail, 'p', '', nodeText(treeFocus, s.me.cls as ClassId));
    if (node.max > 1) add(detail, 'small', '', '한 단계마다 위의 만큼 더해진다');
    const why = block === 'req' ? `앞 마디가 먼저다: ${node.req.map((r) => TREE[r].name).join(' 또는 ')}` : BLOCK_TEXT[block];
    add(detail, 'div', 'why ' + (block === '' ? 'ok' : block), why);
    add(detail, 'small', 'foot', '수련점은 레벨이 오를 때와 편을 처음 넘길 때 한 점씩 생긴다. 되돌리는 데는 값이 들지 않는다. 익힌 것은 다음 판부터 든다.');
  }

  function drawPlace(g: Element, p: Place, status: string): void {
    const art = loadedIcon('atlas', p.kind);
    const a = { class: 'icon' };
    if (art) {
      svg(g, 'image', { class: 'art', href: art.src, x: -24, y: -30, width: 48, height: 42, preserveAspectRatio: 'xMidYMid meet' });
    } else if (p.kind === 'town') {
      svg(g, 'path', { ...a, d: 'M-11 6 V-3 L-5 -9 L1 -3 V6 Z M2 6 V-1 L7 -6 L12 -1 V6 Z' });
    } else if (p.kind === 'castle') {
      svg(g, 'path', { ...a, d: 'M-12 8 V-6 H-8 V-2 H-4 V-10 H4 V-2 H8 V-6 H12 V8 Z' });
    } else if (p.kind === 'mountain') {
      svg(g, 'path', { ...a, d: 'M-14 8 L-4 -10 L2 0 L6 -5 L14 8 Z' });
    } else if (p.kind === 'forest') {
      svg(g, 'path', { ...a, d: 'M-9 8 L-9 3 L-14 3 L-8 -8 L-2 3 L-7 3 L-7 8 Z M4 8 L4 4 L0 4 L6 -6 L12 4 L8 4 L8 8 Z' });
    } else if (p.kind === 'cave') {
      svg(g, 'path', { ...a, d: 'M-12 8 Q-12 -9 0 -9 Q12 -9 12 8 Z' });
      svg(g, 'path', { class: 'hole', d: 'M-5 8 Q-5 -2 0 -2 Q5 -2 5 8 Z' });
    } else if (p.kind === 'gate') {
      svg(g, 'path', { ...a, d: 'M-11 8 V-8 H11 V8 H6 V-3 H-6 V8 Z' });
    } else if (p.kind === 'stone') {
      svg(g, 'path', { ...a, d: 'M-9 8 L-11 -2 L-3 -10 L8 -6 L11 3 L6 8 Z' });
    } else if (p.kind === 'ruin') {
      svg(g, 'path', { ...a, d: 'M-11 8 V-4 H-6 V8 Z M-2 8 V-9 H3 V8 Z M7 8 V0 H12 V8 Z' });
    } else if (p.kind === 'sect') {
      svg(g, 'path', { ...a, d: 'M-13 -2 L0 -10 L13 -2 L9 -2 V8 H-9 V-2 Z' });
    } else {
      svg(g, 'path', { ...a, d: 'M-13 6 Q-6 -8 0 2 Q6 -8 13 6 Z' });
    }
    if (status === 'next') svg(g, 'circle', { class: 'pulse', r: 22 });
  }

  function renderMap(): void {
    const s = state();
    mapBox.style.display = mapOpen && s ? 'flex' : 'none';
    if (!mapOpen || !s) return;
    const unlocked = Math.min(STAGE_COUNT, Math.max(...s.snap.players.map((p) => p.cleared)) + 1);
    const inRun = !!s.snap.run;
    const key = JSON.stringify([mapLayer, mapFocus, unlocked, s.you.cleared, inRun, s.snap.run?.stage]);
    if (key === mapKey) return;
    mapKey = key;
    const underOpen = unlocked > UNDER_GATE;
    const reached = (p: Place) => (p.stage === undefined ? p.layer === 'up' || underOpen : p.stage <= unlocked);
    const statusOf = (p: Place) => (!reached(p) ? 'far' : p.stage === undefined ? 'seen' : p.stage <= s.you.cleared ? 'done' : p.stage === unlocked ? 'next' : 'open');

    mapBox.textContent = '';
    const panel = add(mapBox, 'div', 'panel');
    const head = add(panel, 'header');
    add(head, 'h2', '', '지도');
    for (const layer of ['up', 'down'] as Layer[]) {
      const tab = add(head, 'button', 'tab' + (layer === mapLayer ? ' sel' : ''), LAYER_NAMES[layer]);
      tab.addEventListener('click', () => {
        mapLayer = layer;
        mapFocus = PLACES.find((p) => p.layer === layer && p.stage !== undefined)?.name ?? mapFocus;
        renderMap();
      });
    }
    add(head, 'span', 'pts', `넘긴 편 ${s.you.cleared} / ${STAGE_COUNT}`);
    add(head, 'button', '', '닫기 (M)').addEventListener('click', toggleMap);

    const body = add(panel, 'div', 'body');
    const sheet = svg(body, 'svg', { viewBox: `0 0 ${ATLAS_W} ${ATLAS_H}`, width: ATLAS_W, height: ATLAS_H, class: 'sheet ' + mapLayer });
    svg(sheet, 'rect', { class: 'ground', x: 0, y: 0, width: ATLAS_W, height: ATLAS_H });
    const painted = loadedIcon('map', mapLayer);
    if (painted) {
      svg(sheet, 'image', { href: painted.src, x: 0, y: 0, width: ATLAS_W, height: ATLAS_H, preserveAspectRatio: 'xMidYMid slice' });
      sheet.classList.add('painted');
    }
    if (mapLayer === 'up') {
      svg(sheet, 'path', { class: 'river', d: 'M-10 470 C120 520 240 462 360 500 S600 520 700 486 S820 500 870 470' });
      svg(sheet, 'path', { class: 'ridge', d: 'M150 150 l22 -40 l18 30 l20 -46 l26 50 l16 -24 l22 40 M60 200 l20 -34 l18 26 l16 -30 l22 40' });
      svg(sheet, 'path', { class: 'ridge', d: 'M700 180 l20 -36 l18 28 l22 -44 l24 46 l14 -20 l18 30' });
      svg(sheet, 'path', { class: 'woods', d: 'M460 430 l8 -16 l8 16 z M482 446 l8 -16 l8 16 z M556 372 l8 -16 l8 16 z M574 420 l8 -16 l8 16 z M500 364 l8 -16 l8 16 z M540 448 l8 -16 l8 16 z' });
    } else {
      svg(sheet, 'path', { class: 'ridge', d: 'M40 60 q60 40 120 0 t120 0 t120 0 t120 0 t120 0 t120 0 t120 0 M40 500 q60 -34 120 0 t120 0 t120 0 t120 0 t120 0 t120 0 t120 0' });
      svg(sheet, 'line', { class: 'divide', x1: 430, y1: 70, x2: 430, y2: 200 });
    }
    for (const r of REGION_LABELS) if (r.layer === mapLayer) svg(sheet, 'text', { class: 'region', x: r.x, y: r.y }, r.text);
    const hidden = mapLayer === 'down' && !underOpen;
    if (hidden) {
      svg(sheet, 'rect', { class: 'veil', x: 0, y: 0, width: ATLAS_W, height: ATLAS_H });
      svg(sheet, 'text', { class: 'veiltext', x: ATLAS_W / 2, y: ATLAS_H / 2 }, '결계 아래는 아직 보이지 않는다');
      svg(sheet, 'text', { class: 'veilsub', x: ATLAS_W / 2, y: ATLAS_H / 2 + 30 }, `${UNDER_GATE}편을 넘기면 열린다`);
    } else {
      const byName = new Map(PLACES.map((p) => [p.name, p]));
      for (const [a, b] of ROUTES) {
        const pa = byName.get(a);
        const pb = byName.get(b);
        if (!pa || !pb || pa.layer !== mapLayer) continue;
        svg(sheet, 'line', { class: 'route' + (reached(pa) && reached(pb) ? ' known' : ''), x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y });
      }
      for (const p of PLACES) {
        if (p.layer !== mapLayer) continue;
        const status = statusOf(p);
        const g = svg(sheet, 'g', { class: `place ${status} ${p.kind}${p.name === mapFocus ? ' focus' : ''}${p.stage !== undefined ? ' stage' : ''}`, transform: `translate(${p.x} ${p.y})`, tabindex: 0 });
        svg(g, 'circle', { class: 'hit', r: 26 });
        drawPlace(g, p, status);
        if (p.stage !== undefined) svg(g, 'text', { class: 'num', x: 17, y: -9 }, String(p.stage));
        svg(g, 'text', { class: 'name', y: 26 }, status === 'far' ? '?' : p.name);
        const focus = () => {
          if (mapFocus === p.name) return;
          mapFocus = p.name;
          renderMap();
        };
        g.addEventListener('mouseenter', focus);
        g.addEventListener('click', focus);
      }
      const rose = loadedIcon('misc', 'compass');
      if (mapLayer === 'up' && rose) svg(sheet, 'image', { class: 'rose', href: rose.src, x: ATLAS_W - 80, y: ATLAS_H - 78, width: 64, height: 64 });
      if (mapLayer === 'up') svg(sheet, 'text', { class: 'compass', x: rose ? ATLAS_W - 48 : ATLAS_W - 40, y: rose ? ATLAS_H - 84 : 40 }, '북 ↑');
    }

    const detail = add(body, 'aside', 'detail');
    const place = PLACES.find((p) => p.name === mapFocus && p.layer === mapLayer);
    if (!place || hidden) {
      add(detail, 'h3', '', LAYER_NAMES[mapLayer]);
      add(detail, 'p', '', '위와 아래는 결계로 나뉜다.');
      return;
    }
    const status = statusOf(place);
    add(detail, 'i', '', `${LAYER_NAMES[place.layer]} · ${KIND_NAMES[place.kind]}`);
    add(detail, 'h3', '', status === 'far' ? '아직 가지 못한 땅' : place.name);
    if (status === 'far') {
      add(detail, 'p', '', '앞의 편을 넘기면 길이 이어진다.');
      return;
    }
    add(detail, 'p', '', place.text);
    if (place.stage === undefined) return;
    const st = STAGES[place.stage];
    const boss = st.bosses.length ? [...new Set(st.bosses)].map((b) => MONSTERS[b].name).join(', ') : '끝까지 버틴다';
    const box = add(detail, 'div', 'stagebox');
    add(box, 'b', '', `${place.stage}편 · ${st.title}`);
    add(box, 'span', '', `싸움터  ${st.place}`);
    add(box, 'span', '', `버티는 시간  ${Math.round((st.duration / 60) * 10) / 10}분`);
    add(box, 'span', '', `넘기는 것  ${boss}`);
    add(box, 'span', status === 'done' ? 'done' : '', status === 'done' ? '넘긴 편이다. 다시 나설 수 있다' : '아직 넘기지 못했다');
    const go = add(detail, 'button', 'go', inRun ? '판이 한창이다' : '나선다');
    go.disabled = inRun;
    go.addEventListener('click', () => {
      s.client.start(place.stage as number);
      mapOpen = false;
      renderMap();
    });
  }

  function toggleTree(): void {
    treeOpen = !treeOpen;
    mapOpen = false;
    treeKey = '';
    render();
  }

  function toggleMap(): void {
    mapOpen = !mapOpen;
    treeOpen = false;
    mapKey = '';
    if (mapOpen) {
      const s = state();
      const next = s ? Math.min(STAGE_COUNT, Math.max(...s.snap.players.map((p) => p.cleared)) + 1) : 1;
      const at = PLACES.find((p) => p.stage === (s?.snap.run?.stage ?? next));
      if (at) {
        mapLayer = at.layer;
        mapFocus = at.name;
      }
    }
    render();
  }

  function render(): void {
    renderTree();
    renderMap();
  }

  function close(): boolean {
    if (!treeOpen && !mapOpen) return false;
    treeOpen = mapOpen = false;
    render();
    return true;
  }

  return { render, toggleTree, toggleMap, close, isOpen: () => treeOpen || mapOpen };
}

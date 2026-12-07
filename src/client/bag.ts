import { CLASSES, RARITIES, itemScore } from '../data/content.ts';
import type { GameClient } from '../net/client.ts';
import { sellPrice } from '../sim/world.ts';
import type { Snapshot } from '../sim/world.ts';
import type { Item, Slot, StatKey } from '../sim/types.ts';
import { iconElement } from './icons.ts';
import { itemArtId } from './ui-art.ts';

type Source = { client: () => GameClient | undefined; snap: () => Snapshot | undefined };

export const STAT_NAME: Record<StatKey, string> = { might: '근력', vigor: '체력', mind: '영력', agility: '민첩' };
const STAT_EFFECT: Record<StatKey, string> = { might: '', vigor: '최대 체력과 방어력', mind: '최대 영력', agility: '이동 속도와 치명타 확률' };

function statText(k: StatKey, main: StatKey): string {
  const parts = [k === main ? '공격력(주능력)' : '', STAT_EFFECT[k]].filter(Boolean);
  return parts.length ? `${parts.join(', ')}이 오른다` : '이 역할에는 쓰이지 않는다';
}
const SLOT_NAME: Record<Slot, string> = { weapon: '무기', armor: '방어구', charm: '장신구' };
const RARITY_COLOR = RARITIES.map((r) => r.color);

export function describeItem(it: Item): string {
  const parts: string[] = [];
  if (it.atk) parts.push(`공격 +${it.atk}`);
  if (it.def) parts.push(`방어 +${it.def}`);
  for (const k of Object.keys(it.stats) as StatKey[]) parts.push(`${STAT_NAME[k]} +${it.stats[k]}`);
  return parts.join(', ');
}

function add<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  parent.appendChild(n);
  return n;
}

function tile(parent: Element, it: Item | undefined): HTMLElement {
  const t = add(parent, 'div', 'tile' + (it ? '' : ' empty'));
  if (!it) return t;
  t.style.setProperty('--r', RARITY_COLOR[it.rarity]);
  const art = itemArtId(it.name);
  const pic = art ? iconElement('item', art) : undefined;
  if (pic) t.appendChild(pic);
  else add(t, 'span', 'abbr', it.name.slice(-2));
  return t;
}

export function createBag(source: Source) {
  const box = document.getElementById('bag') as HTMLElement;
  let open = false;
  let key = '';
  let focus: number | undefined;

  const state = () => {
    const client = source.client();
    const you = client?.you;
    const me = source.snap()?.players.find((p) => p.id === client?.id);
    return client && you && me ? { client, you, me } : undefined;
  };

  function render(): void {
    const s = state();
    box.style.display = open && s ? 'flex' : 'none';
    if (!open || !s) return;
    const { client, you, me } = s;
    const next = JSON.stringify([you.base, you.statPoints, you.equip, you.bag, you.atk, you.def, you.gold, me.level, me.maxHp, me.maxMp]);
    if (next === key) return;
    key = next;
    box.textContent = '';

    const panel = add(box, 'div', 'panel');
    const head = add(panel, 'header');
    add(head, 'h2', '', '인물');
    add(head, 'span', 'pts' + (you.statPoints > 0 ? ' has' : ''), `능력치 점수 ${you.statPoints}`);
    add(head, 'span', 'pts gold', `금화 ${you.gold}`);
    add(head, 'button', '', '닫기 (I)').addEventListener('click', toggle);

    const body = add(panel, 'div', 'body');
    const who = add(body, 'section', 'col who');
    const crest = iconElement('role', me.cls);
    const top = add(who, 'div', 'crest');
    if (crest) top.appendChild(crest);
    const name = add(top, 'div');
    add(name, 'b', '', me.name);
    add(name, 'span', '', `${CLASSES[me.cls].name} · Lv ${me.level}`);
    add(who, 'h3', '', '능력치');
    for (const k of Object.keys(STAT_NAME) as StatKey[]) {
      const row = add(who, 'div', 'stat');
      add(row, 'span', '', STAT_NAME[k]);
      add(row, 'b', '', String(you.base[k]));
      const plus = add(row, 'button', 'plus', '+');
      plus.disabled = you.statPoints <= 0;
      plus.addEventListener('click', () => client.spend(k));
      add(who, 'small', 'stat-note', statText(k, CLASSES[me.cls].main));
    }
    add(who, 'h3', '', '드러난 힘');
    for (const [label, value] of [
      ['공격력', you.atk],
      ['방어력', you.def],
      ['최대 체력', me.maxHp],
      ['최대 영력', me.maxMp],
    ] as const) {
      const row = add(who, 'div', 'stat dim');
      add(row, 'span', '', label);
      add(row, 'b', '', String(value));
    }

    const gear = add(body, 'section', 'col gear');
    add(gear, 'h3', '', '착용');
    for (const slot of Object.keys(SLOT_NAME) as Slot[]) {
      const it = you.equip[slot];
      const row = add(gear, 'div', 'worn');
      tile(row, it);
      const txt = add(row, 'div', 'txt');
      add(txt, 'i', '', SLOT_NAME[slot]);
      const b = add(txt, 'b', '', it ? it.name : '비어 있음');
      if (it) b.style.color = RARITY_COLOR[it.rarity];
      add(txt, 'span', '', it ? describeItem(it) : '');
    }
    add(gear, 'h3', '', `가방  ${you.bag.length}칸`);
    const grid = add(gear, 'div', 'grid');
    if (you.bag.length === 0) add(gear, 'p', 'dim', '비어 있다. 판을 넘기면 장비를 얻는다.');
    for (const it of you.bag) {
      const cur = you.equip[it.slot];
      const t = tile(grid, it);
      t.tabIndex = 0;
      if (!cur || itemScore(it) > itemScore(cur)) add(t, 'em', 'better', '▲');
      t.dataset.id = String(it.id);
      if (it.id === focus) t.classList.add('focus');
      const show = () => {
        if (focus === it.id) return;
        focus = it.id;
        for (const other of grid.querySelectorAll<HTMLElement>('.tile')) other.classList.toggle('focus', other.dataset.id === String(focus));
        showDetail();
      };
      t.addEventListener('mouseenter', show);
      t.addEventListener('focus', show);
      t.addEventListener('click', () => client.equip(it.id));
      t.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (focus === it.id) focus = undefined;
        client.sell(it.id);
      });
    }

    const detail = add(body, 'aside', 'detail');
    const showDetail = () => {
      detail.textContent = '';
      fillDetail(detail, you, focus);
    };
    showDetail();
  }

  function fillDetail(detail: HTMLElement, you: NonNullable<GameClient['you']>, id: number | undefined): void {
    const it = you.bag.find((b) => b.id === id);
    if (!it) {
      add(detail, 'h3', '', '가방');
      add(detail, 'p', '', '장비에 손을 올리면 여기서 본다. 왼쪽 누름은 착용, 오른쪽 누름은 판매다.');
      add(detail, 'small', 'foot', '판 밖으로 들고 나온 레벨, 능력치, 장비, 금화는 다시 접속해도 이어진다.');
      return;
    }
    const cur = you.equip[it.slot];
    add(detail, 'i', '', `${SLOT_NAME[it.slot]} · ${RARITIES[it.rarity].name}`);
    const h = add(detail, 'h3', '', it.name);
    h.style.color = RARITY_COLOR[it.rarity];
    add(detail, 'p', '', describeItem(it) || '덤 없음');
    add(detail, 'em', '', cur ? `지금 착용: ${cur.name}` : '지금 이 자리는 비어 있다');
    if (cur) add(detail, 'small', '', describeItem(cur));
    const better = !cur || itemScore(it) > itemScore(cur);
    add(detail, 'div', 'why' + (better ? ' ok' : ''), better ? '지금 것보다 낫다 · 왼쪽 누름으로 착용' : '지금 것이 더 낫다');
    add(detail, 'small', 'foot', `오른쪽 누름: 금화 ${sellPrice(it)} 에 판다`);
  }

  function toggle(): void {
    open = !open;
    key = '';
    focus = undefined;
    render();
  }

  function close(): void {
    if (!open) return;
    open = false;
    render();
  }

  return { render, toggle, close };
}

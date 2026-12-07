import { RULES } from '../data/content.ts';
import type { GameClient } from '../net/client.ts';
import type { Snapshot } from '../sim/world.ts';
import { iconElement, loadedIcon } from './icons.ts';

type Source = {
  client: () => GameClient | undefined;
  snap: () => Snapshot | undefined;
  openBag: () => void;
  openTree: () => void;
  openMap: () => void;
};

type Entry = { label: string; key: string; group: string; id: string; badge: number; open: () => void };

function add<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  parent.appendChild(n);
  return n;
}

export function createMenu(source: Source) {
  const forgeBox = document.getElementById('forge') as HTMLElement;
  const menuBox = document.getElementById('menu') as HTMLElement;
  let forgeKey = '';
  let menuKey = '';

  function renderForge(client: GameClient, you: NonNullable<GameClient['you']>): void {
    const key = JSON.stringify([you.gold, you.forge, you.bag.length, !!loadedIcon('hud', 'gold')]);
    if (key === forgeKey) return;
    forgeKey = key;
    forgeBox.textContent = '';
    add(forgeBox, 'h3', '', '포가 화로');
    const purse = add(forgeBox, 'div', 'purse');
    const coin = iconElement('hud', 'gold');
    if (coin) purse.appendChild(coin);
    add(purse, 'span', '', `금화 ${you.gold}`);
    const full = you.bag.length >= RULES.bag_max;
    const btn = add(forgeBox, 'button', 'stage', `장비 벼리기 · 금화 ${you.forge}`);
    btn.disabled = full || you.gold < you.forge;
    btn.addEventListener('click', () => client.forge());
    add(forgeBox, 'small', 'dim', full ? '가방이 가득 찼다. 팔거나 입은 뒤 벼린다' : you.gold < you.forge ? '금화가 모자라다. 판을 넘기면 쌓인다' : '새 장비 하나를 벼려 가방에 넣는다');
  }

  function renderMenu(entries: Entry[]): void {
    const key = JSON.stringify(entries.map((e) => [e.id, e.badge, !!loadedIcon(e.group, e.id)]));
    if (key === menuKey) return;
    menuKey = key;
    menuBox.textContent = '';
    for (const e of entries) {
      const btn = add(menuBox, 'button', 'item' + (e.badge > 0 ? ' has' : ''));
      btn.title = `${e.label} (${e.key})`;
      const pic = iconElement(e.group, e.id);
      if (pic) btn.appendChild(pic);
      add(btn, 'b', '', e.label);
      add(btn, 'kbd', '', e.key);
      if (e.badge > 0) add(btn, 'em', '', String(e.badge));
      btn.addEventListener('click', e.open);
    }
  }

  function render(): void {
    const client = source.client();
    const you = client?.you;
    const snap = source.snap();
    const me = snap?.players.find((p) => p.id === client?.id);
    if (!client || !you || !snap || !me) {
      forgeBox.style.display = 'none';
      menuBox.style.display = 'none';
      return;
    }
    forgeBox.style.display = snap.run ? 'none' : 'block';
    menuBox.style.display = 'flex';
    if (!snap.run) renderForge(client, you);
    renderMenu([
      { label: '인물', key: 'I', group: 'role', id: me.cls, badge: you.statPoints, open: source.openBag },
      { label: '경지', key: 'K', group: 'tree', id: 'gam', badge: you.points, open: source.openTree },
      { label: '지도', key: 'M', group: 'misc', id: 'compass', badge: 0, open: source.openMap },
    ]);
  }

  return { render };
}

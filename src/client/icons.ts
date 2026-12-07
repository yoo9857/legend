const loaded = new Map<string, HTMLImageElement>();

const urlOf = (group: string, id: string) => (group === 'map' ? `/assets/map_${id}.png` : `/assets/${group}/${id}.png`);

export function preloadIcons(group: string, ids: string[]): void {
  for (const id of ids) {
    const img = new Image();
    img.onload = () => loaded.set(`${group}/${id}`, img);
    img.src = urlOf(group, id);
  }
}

export const loadedIcon = (group: string, id: string): HTMLImageElement | undefined => loaded.get(`${group}/${id}`);

export function iconElement(group: string, id: string): HTMLImageElement | undefined {
  const img = loadedIcon(group, id);
  if (!img) return undefined;
  const copy = new Image();
  copy.src = img.src;
  return copy;
}

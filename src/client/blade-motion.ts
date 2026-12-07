import { dirIndex, isoX, isoY } from './sprites.ts';

export type BladeSwing = { born: number; direction: number };
const sheets: Array<HTMLImageElement | undefined> = [];
const offsets = [17.2, 27, 12.8, -2, 11.8, 25, 14.8, 3.3962];
const scales = [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.1782];
let preloaded = false;

export function loadBladeSwing(): void {
  if (preloaded) return;
  preloaded = true;
  for (let d = 0; d < 8; d++) {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === 1536 && img.naturalHeight === 256) sheets[d] = img;
    };
    img.src = '/assets/blade/attack_v1_' + d + '.png';
  }
}

export function beginBladeSwing(born: number, dx: number, dy: number): BladeSwing {
  return { born, direction: dirIndex(isoX(dx, dy), isoY(dx, dy) * 2) };
}

export function bladeSwingFrame(age: number): number | undefined {
  if (age < 0 || age >= 230) return undefined;
  return age < 20 ? 0 : age < 42 ? 1 : age < 65 ? 2 : age < 100 ? 3 : age < 153 ? 4 : 5;
}

export function drawBladeSwing(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, now: number, swing: BladeSwing): boolean {
  const i = bladeSwingFrame(now - swing.born);
  const img = sheets[swing.direction];
  if (i === undefined || !img) return false;
  const f = scales[swing.direction];
  const dim = size * f;
  const y0 = y - (220 / 256) * dim + offsets[swing.direction] * size / 256;
  ctx.drawImage(img, i * 256, 0, 256, 256, x - dim / 2, y0, dim, dim);
  return true;
}


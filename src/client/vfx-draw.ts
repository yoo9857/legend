import { WEAPONS, weaponStat } from '../data/saga.ts';
import type { GameEvent } from '../sim/types.ts';

export type View = {
  ctx: CanvasRenderingContext2D;
  sx: (x: number, y: number) => number;
  sy: (x: number, y: number) => number;
  path: (wx: number, wy: number, build: () => void) => void;
};
export type FxEvent = Extract<GameEvent, { e: 'fx' }>;
export type At = { x: number; y: number; r: number; dir?: number; half?: number };
export type Look = { x: number; y: number; r: number; dir: number; half: number; seed: number; born: number; life: number; t: number; age: number };
export type Paint = (view: View, me: Look, now: number) => void;
export type Tone = { color: string; core: string };
export type Layer = 'ground' | 'air';
export type Shape = 'slash' | 'whirl' | 'rune' | 'shock' | 'boom' | 'crack' | 'streak' | 'pillar' | 'gate' | 'scorch';
export type BurstOpts = { z?: number; up?: number; life?: number; size?: number; gravity?: number; add?: boolean; soft?: boolean; spin?: number; cx?: number; cy?: number; vx?: number; vy?: number; streak?: number };
export type ShotView = { id: number; x: number; y: number; gy: number; wx: number; wy: number; angle: number; fresh: boolean };
export type Kit = {
  now: () => number;
  shape: (shape: Shape, at: At, tone: Tone, life: number, add?: boolean) => void;
  mark: (layer: Layer, at: At, life: number, paint: Paint) => void;
  field: (look: string, at: At, life: number, paints: { ground?: Paint; air?: Paint; end?: (me: Look) => void }) => void;
  follow: (look: string, x: number, y: number) => void;
  burst: (x: number, y: number, count: number, speed: number, color: string, opts?: BurstOpts) => void;
  shake: (power: number, ms: number) => void;
  flash: (at: At, r: number) => void;
};
export type Art = { cast?: (ev: FxEvent) => void; strike?: (ev: FxEvent) => void; shot?: (view: View, s: ShotView, now: number) => void };

export const TAU = Math.PI * 2;
export const GOLD: Tone = { color: '#ffd84a', core: '#fffbe6' };
export const FIRE: Tone = { color: '#ff7a1a', core: '#ffe9a8' };

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const ease = {
  outQuart: (t: number) => 1 - (1 - clamp01(t)) ** 4,
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * clamp01(t))),
  inQuad: (t: number) => clamp01(t) ** 2,
};
export const fadeEdges = (t: number, rise: number, fall: number) => Math.min(clamp01(t / rise), clamp01((1 - t) / fall));

const rgbCache = new Map<string, string>();
export function rgbOf(hex: string): string {
  let v = rgbCache.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    rgbCache.set(hex, v);
  }
  return v;
}

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha = 1): void {
  if (r <= 0.5 || alpha <= 0.005) return;
  const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function tileScale(view: View): number {
  return Math.hypot(view.sx(1, 0) - view.sx(0, 0), 2 * (view.sy(1, 0) - view.sy(0, 0)));
}

export function flatTurn(view: View): number {
  return Math.atan2(2 * (view.sy(1, 0) - view.sy(0, 0)), view.sx(1, 0) - view.sx(0, 0));
}

export function flat(view: View, wx: number, wy: number): { k: number; turn: number } {
  const turn = flatTurn(view);
  view.ctx.save();
  view.ctx.translate(view.sx(wx, wy), view.sy(wx, wy));
  view.ctx.scale(1, 0.5);
  return { k: tileScale(view), turn };
}

export function screenAngle(view: View, dir: number): number {
  return Math.atan2(view.sy(Math.cos(dir), Math.sin(dir)) - view.sy(0, 0), view.sx(Math.cos(dir), Math.sin(dir)) - view.sx(0, 0));
}

export function timing(look: string): { windup: number; seq: number; volleys: number } {
  if (!WEAPONS[look]) return { windup: 0, seq: 0, volleys: 1 };
  const s = weaponStat(look, 1);
  return { windup: s.windup * 1000, seq: Math.max(1, s.volleys) * s.volleyGap * 1000, volleys: Math.max(1, s.volleys) };
}

export function jagged(ax: number, ay: number, bx: number, by: number, segs: number, amp: number): [number, number][] {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const pts: [number, number][] = [[ax, ay]];
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const off = (Math.random() - 0.5) * 2 * amp * Math.sin(f * Math.PI);
    pts.push([ax + dx * f - (dy / len) * off, ay + dy * f + (dx / len) * off]);
  }
  pts.push([bx, by]);
  return pts;
}

export function trace(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

export function steps(ctx: CanvasRenderingContext2D, layers: [string, number, number][]): void {
  for (const [color, width, alpha] of layers) {
    if (alpha <= 0.005) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.stroke();
  }
}

export function bolt(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, alpha: number, colors: readonly [string, string, string], amp = 18, branches = 2): void {
  const pts = jagged(ax, ay, bx, by, Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 26)), amp);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, pts);
  steps(ctx, [[colors[0], 11, 0.3 * alpha], [colors[1], 4.5, 0.85 * alpha], [colors[2], 1.8, alpha]]);
  const base = Math.atan2(by - ay, bx - ax);
  for (let b = 0; b < branches && pts.length > 2; b++) {
    const [px, py] = pts[1 + Math.floor(Math.random() * (pts.length - 2))];
    const a = base + rand(-1, 1) * 0.9;
    const l = rand(18, 46);
    trace(ctx, jagged(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, 3, 6));
    steps(ctx, [[colors[1], 2.4, 0.6 * alpha], [colors[2], 1, 0.85 * alpha]]);
  }
  ctx.restore();
}

export function taper(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, layers: [number, number, string, number][]): void {
  for (const [len, width, color, alpha] of layers) {
    if (alpha <= 0.005) continue;
    const nx = -Math.sin(angle) * width;
    const ny = Math.cos(angle) * width;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * width * 0.6, y + Math.sin(angle) * width * 0.6);
    ctx.lineTo(x + nx, y + ny);
    ctx.lineTo(x - Math.cos(angle) * len, y - Math.sin(angle) * len);
    ctx.lineTo(x - nx, y - ny);
    ctx.closePath();
    ctx.fill();
  }
}

export function talisman(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, scale: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f3df9a';
  ctx.strokeStyle = '#5a3a10';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-6, -10, 12, 20);
  ctx.strokeRect(-6, -10, 12, 20);
  ctx.strokeStyle = '#c0261c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(0, 7);
  ctx.moveTo(-3, -3);
  ctx.lineTo(3, -3);
  ctx.moveTo(-3, 3);
  ctx.lineTo(3, 3);
  ctx.stroke();
  ctx.restore();
}

export function sword(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  const w = len * 0.09;
  const blade = (scale: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(len * scale, 0);
    ctx.lineTo(len * 0.18, -w * scale);
    ctx.lineTo(0, -w * 0.7 * scale);
    ctx.lineTo(0, w * 0.7 * scale);
    ctx.lineTo(len * 0.18, w * scale);
    ctx.closePath();
    ctx.fill();
  };
  blade(1, '#7a4c10');
  blade(0.92, '#f0c040');
  blade(0.8, '#fff6d0');
  ctx.fillStyle = '#b8801c';
  ctx.fillRect(-2, -w * 1.9, 4, w * 3.8);
  ctx.fillStyle = '#5a3412';
  ctx.fillRect(-len * 0.24, -w * 0.45, len * 0.22, w * 0.9);
  ctx.restore();
}

export function flame(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, colors: readonly string[], alpha: number, flick: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  colors.forEach((color, i) => {
    const s = 1 - i / (colors.length + 0.5);
    const hh = h * s * (1 + flick * 0.15);
    const ww = h * 0.36 * s;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + flick * 3 * s, y - hh);
    ctx.quadraticCurveTo(x + ww * 1.1, y - hh * 0.25, x, y + ww * 0.55);
    ctx.quadraticCurveTo(x - ww * 1.1, y - hh * 0.25, x + flick * 3 * s, y - hh);
    ctx.fill();
  });
  ctx.restore();
}

export function strip(ctx: CanvasRenderingContext2D, pts: [number, number][], widths: number[]): void {
  const n = pts.length;
  const right: [number, number][] = [];
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const [x1, y1] = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / l) * widths[i] * 0.5;
    const ny = ((x1 - x0) / l) * widths[i] * 0.5;
    if (i === 0) ctx.moveTo(pts[i][0] + nx, pts[i][1] + ny);
    else ctx.lineTo(pts[i][0] + nx, pts[i][1] + ny);
    right.push([pts[i][0] - nx, pts[i][1] - ny]);
  }
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
}

export function layered(ctx: CanvasRenderingContext2D, pts: [number, number][], widths: number[], layers: [number, string, number][]): void {
  for (const [w, color, alpha] of layers) {
    if (alpha <= 0.01) continue;
    strip(ctx, pts, widths.map((v) => v * w));
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function crescent(ctx: CanvasRenderingContext2D, R: number, tail: number, head: number, width: number, layers: [number, string, number][]): void {
  if (Math.abs(head - tail) < 0.02) return;
  const n = 24;
  for (const [w, color, alpha] of layers) {
    if (alpha <= 0.01) continue;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = tail + ((head - tail) * i) / n;
      if (i === 0) ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R);
      else ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    for (let i = n; i >= 0; i--) {
      const s = i / n;
      const a = tail + (head - tail) * s;
      const rr = R - width * w * Math.sin(Math.PI * s ** 1.6);
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function arcStroke(ctx: CanvasRenderingContext2D, R: number, a0: number, a1: number, width: number, layers: [number, string, number][], taper = 0.5): void {
  if (Math.abs(a1 - a0) < 0.01) return;
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 14));
  for (const [w, color, alpha] of layers) {
    if (alpha <= 0.01) continue;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const a = a0 + (a1 - a0) * s;
      const r = R + width * w * 0.5 * Math.sin(Math.PI * s) ** taper;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (let i = n; i >= 0; i--) {
      const s = i / n;
      const a = a0 + (a1 - a0) * s;
      const r = R - width * w * 0.5 * Math.sin(Math.PI * s) ** taper;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function softRing(ctx: CanvasRenderingContext2D, R: number, width: number, rgb: string, alpha: number): void {
  if (alpha <= 0.01 || R <= 1) return;
  const inner = Math.max(0, R - width);
  const g = ctx.createRadialGradient(0, 0, inner, 0, 0, R + width);
  g.addColorStop(0, `rgba(${rgb},0)`);
  g.addColorStop(0.5, `rgba(${rgb},${Math.min(1, alpha)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R + width, 0, TAU);
  ctx.fill();
}

export function shockArcs(ctx: CanvasRenderingContext2D, R: number, t: number, seed: number, layers: [number, string, number][], count = 6, thick = 0.09): void {
  for (let i = 0; i < count; i++) {
    const a0 = seed + (i * TAU) / count + hash(seed + i) * 0.7 + t * 0.5;
    const span = (TAU / count) * (0.45 + 0.4 * hash(seed * 2 + i));
    arcStroke(ctx, R * (0.95 + 0.1 * hash(seed + i * 3)), a0, a0 + span, R * thick * (1 - 0.7 * t), layers, 0.6);
  }
}

export function glyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, seed: number, layers: [number, string, number][]): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const strokes = 2 + Math.floor(hash(seed) * 2);
  for (let k = 0; k < strokes; k++) {
    const cx = (hash(seed * 3.1 + k * 7.7) - 0.5) * size * 0.8;
    const cy = (hash(seed * 5.3 + k * 2.9) - 0.5) * size * 0.8;
    const ang = hash(seed + k * 13.1) * Math.PI;
    const len = size * (0.55 + 0.45 * hash(seed * 1.7 + k));
    const bend = (hash(seed * 9.1 + k) - 0.5) * size * 0.6;
    const pts: [number, number][] = [];
    const widths: number[] = [];
    for (let s = 0; s <= 6; s++) {
      const p = s / 6;
      const along = (p - 0.5) * len;
      const off = bend * Math.sin(Math.PI * p);
      pts.push([cx + Math.cos(ang) * along - Math.sin(ang) * off, cy + Math.sin(ang) * along + Math.cos(ang) * off]);
      widths.push(size * 0.24 * (1 - 0.7 * p) * Math.min(1, p * 5 + 0.35));
    }
    layered(ctx, pts, widths, layers);
  }
  ctx.restore();
}

export type SealStyle = 'sword' | 'thunder' | 'trigram' | 'leaf';

function radialBlade(ctx: CanvasRenderingContext2D, ang: number, r0: number, r1: number, w: number, layers: [number, string, number][], belly = 0.25): void {
  const pts: [number, number][] = [];
  const widths: number[] = [];
  for (let s = 0; s <= 8; s++) {
    const p = s / 8;
    const r = r0 + (r1 - r0) * p;
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    widths.push(w * (p < belly ? p / belly : (1 - p) / (1 - belly)) ** 0.7);
  }
  layered(ctx, pts, widths, layers);
}

function bar(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, layers: [number, string, number][]): void {
  const pts: [number, number][] = [];
  const widths: number[] = [];
  for (let s = 0; s <= 6; s++) {
    const p = s / 6;
    pts.push([x0 + (x1 - x0) * p, y0 + (y1 - y0) * p]);
    widths.push(w * Math.sin(Math.PI * p) ** 0.35);
  }
  layered(ctx, pts, widths, layers);
}

export function seal(ctx: CanvasRenderingContext2D, R: number, now: number, seed: number, ramp: readonly string[], reveal: number, alpha: number, style: SealStyle, detail = 1): void {
  if (alpha <= 0.01 || R < 4) return;
  const mid = ramp[1];
  const bright = ramp[2];
  const white = ramp[ramp.length - 1];
  const a = Math.min(1, alpha);
  const rv = clamp01(reveal);
  const spin = now / 2600 + seed;
  const full: [number, string, number][] = [[1, mid, 0.5 * a], [0.45, bright, 0.9 * a], [0.16, white, a]];
  const thin: [number, string, number][] = [[1, mid, 0.55 * a], [0.4, bright, 0.95 * a]];
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R * 1.15);
  halo.addColorStop(0, `rgba(${rgbOf(bright)},${0.16 * a})`);
  halo.addColorStop(0.75, `rgba(${rgbOf(mid)},${0.09 * a})`);
  halo.addColorStop(1, `rgba(${rgbOf(mid)},0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.15, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a0 = spin + (i * TAU) / 4 + 0.09;
    arcStroke(ctx, R, a0, a0 + (TAU / 4 - 0.18) * rv, R * 0.055, full, 0.35);
  }
  arcStroke(ctx, R * 1.07, -spin * 0.6, -spin * 0.6 + TAU * 0.97 * rv, R * 0.014, [[1, bright, 0.55 * a]], 0.25);
  const n = Math.max(8, Math.round(22 * detail));
  for (let i = 0; i < n; i++) {
    if (i / n > rv) break;
    const ang = -spin * 0.7 + (i * TAU) / n;
    glyph(ctx, Math.cos(ang) * R * 0.865, Math.sin(ang) * R * 0.865, R * 0.085, ang + Math.PI / 2, seed * 31 + i, thin);
  }
  arcStroke(ctx, R * 0.74, spin * 1.3, spin * 1.3 + TAU * rv, R * 0.024, thin, 0.25);
  ctx.fillStyle = white;
  for (let i = 0; i < 8; i++) {
    if (i / 8 > rv) break;
    const ang = spin * 1.3 + (i * TAU) / 8;
    ctx.save();
    ctx.translate(Math.cos(ang) * R * 0.74, Math.sin(ang) * R * 0.74);
    ctx.rotate(ang + Math.PI / 4);
    ctx.globalAlpha = a;
    ctx.fillRect(-R * 0.022, -R * 0.022, R * 0.044, R * 0.044);
    ctx.restore();
  }
  const inner = clamp01(rv * 1.6 - 0.6);
  if (inner > 0) {
    const layers: [number, string, number][] = [[1, mid, 0.5 * a * inner], [0.45, bright, 0.9 * a * inner], [0.16, white, a * inner]];
    if (style === 'sword') {
      for (let i = 0; i < 8; i++) radialBlade(ctx, -spin * 0.4 + (i * TAU) / 8, R * 0.2, R * 0.66, R * 0.075, layers);
    } else if (style === 'leaf') {
      for (let i = 0; i < 6; i++) {
        const ang = spin * 0.6 + (i * TAU) / 6;
        radialBlade(ctx, ang, R * 0.18, R * 0.64, R * 0.04, layers, 0.5);
        for (let b = 1; b <= 3; b++) {
          const r = R * (0.24 + b * 0.1);
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          for (const side of [-1, 1]) {
            const ba = ang + Math.PI - side * 0.55;
            bar(ctx, px, py, px + Math.cos(ba) * R * 0.09, py + Math.sin(ba) * R * 0.09, R * 0.022, layers);
          }
        }
      }
    } else if (style === 'thunder') {
      for (let q = 0; q < 2; q++) {
        for (let e = 0; e < 4; e++) {
          const a0 = -spin * 1.1 + (q * Math.PI) / 4 + (e * TAU) / 4;
          const a1 = a0 + TAU / 4;
          bar(ctx, Math.cos(a0) * R * 0.6, Math.sin(a0) * R * 0.6, Math.cos(a1) * R * 0.6, Math.sin(a1) * R * 0.6, R * 0.03, layers);
        }
      }
      for (let i = 0; i < 4; i++) {
        const ang = spin * 0.8 + (i * TAU) / 4 + Math.PI / 8;
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        let px = Math.cos(ang) * R * 0.16;
        let py = Math.sin(ang) * R * 0.16;
        for (let z = 1; z <= 4; z++) {
          const r = R * (0.16 + z * 0.1);
          const off = (z % 2 ? 1 : -1) * R * 0.05 * (z < 4 ? 1 : 0);
          const qx = Math.cos(ang) * r + nx * off;
          const qy = Math.sin(ang) * r + ny * off;
          bar(ctx, px, py, qx, qy, R * 0.032 * (1 - z * 0.15), layers);
          px = qx;
          py = qy;
        }
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const ang = spin * 0.5 + (i * TAU) / 8;
        const cx = Math.cos(ang);
        const cy = Math.sin(ang);
        for (let b = 0; b < 3; b++) {
          const r = R * (0.5 + b * 0.055);
          const half = R * 0.075;
          const x = cx * r;
          const y = cy * r;
          if ((i >> b) & 1) {
            bar(ctx, x - cy * half, y + cx * half, x - cy * half * 0.18, y + cx * half * 0.18, R * 0.028, layers);
            bar(ctx, x + cy * half * 0.18, y - cx * half * 0.18, x + cy * half, y - cx * half, R * 0.028, layers);
          } else bar(ctx, x - cy * half, y + cx * half, x + cy * half, y - cx * half, R * 0.028, layers);
        }
      }
      const r = R * 0.17;
      ctx.save();
      ctx.rotate(spin * 2);
      ctx.globalAlpha = 0.45 * a * inner;
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.9 * a * inner;
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.fill();
      ctx.restore();
    }
  }
  arcStroke(ctx, R * 0.13, spin * 2.2, spin * 2.2 + TAU * rv, R * 0.02, thin, 0.3);
  glow(ctx, 0, 0, R * 0.22, rgbOf(bright), 0.5 * a);
  for (let k = 0; k < 3; k++) {
    const ang = now / 420 + (k * TAU) / 3 + seed;
    glow(ctx, Math.cos(ang) * R, Math.sin(ang) * R, R * 0.07, rgbOf(white), a * rv);
    const ang2 = -now / 300 + (k * TAU) / 3 + seed;
    glow(ctx, Math.cos(ang2) * R * 0.74, Math.sin(ang2) * R * 0.74, R * 0.05, rgbOf(bright), a * rv);
  }
}

export function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number, fletch: string, alpha = 1, head = '#b8c2cc'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#4a3018';
  ctx.fillRect(-len, -1.3, len, 2.6);
  ctx.fillStyle = '#c89a62';
  ctx.fillRect(-len, -1.3, len, 1);
  ctx.fillStyle = '#2a2a30';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-0.5, -4.2);
  ctx.lineTo(1.5, 0);
  ctx.lineTo(-0.5, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.moveTo(9, -0.3);
  ctx.lineTo(0.2, -3.6);
  ctx.lineTo(1.8, -0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fletch;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-len + 9, side * 1);
    ctx.quadraticCurveTo(-len + 2, side * 6.5, -len - 3, side * 6);
    ctx.lineTo(-len + 1, side * 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

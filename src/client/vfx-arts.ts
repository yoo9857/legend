import { FIRE, GOLD, TAU, arrow, bolt, clamp01, crescent, ease, fadeEdges, flame, flat, flatTurn, glow, layered, pick, rand, rgbOf, screenAngle, seal, shockArcs, softRing, sword, talisman, taper, tileScale, timing } from './vfx-draw.ts';
import type { Art, At, BurstOpts, Kit, Look, Paint, SealStyle, View } from './vfx-draw.ts';

type Ramp = readonly [string, string, string, string];

const BLADE: Ramp = ['#5a3a10', '#c08a2a', '#f0cc70', '#fff6dc'];
const GOLD_R: Ramp = ['#6a4208', '#c8901e', '#ffe27a', '#fffdf0'];
const LEAF: Ramp = ['#2e6a1e', '#8fd85a', '#e4ffb0', '#fffde0'];
const LEAF_GOLD: Ramp = ['#3a5a14', '#b8d84a', '#f4f0a0', '#ffffff'];
const BLUE: Ramp = ['#1a2a6a', '#3a6aff', '#8fd8ff', '#ffffff'];
const PURE: Ramp = ['#1a3a6a', '#5aa8ff', '#c8ecff', '#ffffff'];
const SPIRIT: Ramp = ['#0e5a52', '#2fc8a8', '#a8ffe8', '#f4fffb'];
const FIRE_R: Ramp = ['#9a240a', '#ff6a14', '#ffc060', '#fff2c8'];
const CYAN: Ramp = ['#0e4a6a', '#3ac8ff', '#bff4ff', '#ffffff'];
const STAMP: Ramp = ['#1a2a6a', '#3a6aff', '#ffe27a', '#ffffff'];
const BOLT_RAMP = ['#3a6aff', '#8fd8ff', '#ffffff'] as const;
const GOLD_BOLT = ['#ff9a20', '#ffe890', '#ffffff'] as const;
const EMBERS = ['#fff0b0', '#ffd27a', '#ffb030', '#ff7a1a', '#ff4a12'] as const;
const SPARKS = ['#fffbe6', '#ffe890', '#ffd84a'] as const;
const ZAP = ['#8fd8ff', '#ffffff', '#ffe890'] as const;
const PUFFS = ['#ffb030', '#ff7a1a', '#ff4a12', '#ffe27a'] as const;
const DUST = ['#8a7458', '#6e5a44', '#a89070'] as const;

const tiers = (r: Ramp, a: number): [number, string, number][] => [[1, r[0], 0.5 * a], [0.55, r[1], 0.75 * a], [0.24, r[2], 0.95 * a], [0.09, r[3], a]];

export function createArts(kit: Kit) {
  const lastStrike = new Map<string, number>();
  const first = (key: string, gap = 350) => {
    const now = kit.now();
    const prev = lastStrike.get(key) ?? -1e9;
    lastStrike.set(key, now);
    return now - prev > gap;
  };

  function ring(x: number, y: number, r: number, count: number, out: number, colors: readonly string[], opts: BurstOpts): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const d = r * rand(0.35, 1);
      kit.burst(x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 0, pick(colors), { ...opts, vx: Math.cos(a) * out, vy: Math.sin(a) * out, cx: x, cy: y });
    }
  }

  function scatter(at: At, count: number, colors: readonly string[], opts: BurstOpts): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const d = at.r * Math.sqrt(Math.random());
      kit.burst(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 1, 0.2, pick(colors), opts);
    }
  }

  function sparks(x: number, y: number, count: number, colors: readonly string[], speed = 6, z = 20, dir?: number, cone = Math.PI): void {
    for (let i = 0; i < count; i++) {
      const a = dir === undefined ? Math.random() * TAU : dir + rand(-cone, cone);
      const v = rand(speed * 0.5, speed);
      kit.burst(x, y, 1, 0, pick(colors), { z: rand(z * 0.6, z * 1.4), up: rand(20, 120), life: rand(160, 280), size: rand(1.6, 2.6), add: true, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 160, streak: 0.04 });
    }
  }

  const later = (ms: number, paint: Paint): Paint => (view, me, now) => {
    if (me.age < ms) return;
    const age = me.age - ms;
    paint(view, { ...me, age, t: age / Math.max(1, me.life - ms) }, now);
  };

  function swirlStreaks(ctx: CanvasRenderingContext2D, R: number, ramp: Ramp, a: number, count: number, turn: number, seed: number, reach = 1, thick = 1): void {
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count;
      const base = seed + i * 2.39 + turn * (1.5 - f);
      const span = 1.1 + 0.9 * (1 - f);
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 16; s++) {
        const p = s / 16;
        const rr = R * (0.18 + 0.84 * f) * reach * (1 - 0.15 * p);
        const ang = base + span * p;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
        widths.push(R * (0.045 + 0.05 * (1 - f)) * thick * Math.sin(Math.PI * p ** 1.3) ** 0.8);
      }
      layered(ctx, pts, widths, tiers(ramp, a * (1 - f * 0.45)));
    }
  }

  const swirlPaint = (ramp: Ramp, count: number, turnTo = 2.8): Paint => (view, me) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k;
    const a = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, R, rgbOf(ramp[2]), 0.18 * a);
    swirlStreaks(ctx, R, ramp, a, count, ease.outQuart(me.t) * turnTo, me.seed, 0.8 + 0.2 * ease.outQuart(me.t));
    ctx.restore();
  };

  const inSwirl = (ramp: Ramp): Paint => (view, me) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k;
    const a = ease.outQuart(me.t * 2) * (1 - ease.inQuad(clamp01((me.t - 0.8) / 0.2)));
    ctx.globalCompositeOperation = 'lighter';
    swirlStreaks(ctx, R, ramp, a * 0.9, 9, me.t * 3.4, me.seed, 1.15 - 0.85 * ease.inQuad(me.t), 0.8);
    glow(ctx, 0, 0, R * 0.35 * (0.4 + me.t), rgbOf(ramp[3]), 0.5 * me.t);
    ctx.restore();
  };

  const risePaint = (ramp: Ramp, count: number, H: number): Paint => (view, me) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const R = me.r * tileScale(view);
    const fade = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const h0 = (i / count) * 0.55 + me.t * 0.45;
      const phase = me.seed + i * 2.4 + me.age / 80;
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 16; s++) {
        const p = s / 16;
        const h = Math.min(1, h0 + 0.3 * p);
        const rr = R * (0.5 - 0.22 * h);
        const ang = phase + 2.6 * p;
        pts.push([bx + Math.cos(ang) * rr, by - H * h + Math.sin(ang) * rr * 0.36]);
        widths.push(16 * (1 - 0.5 * h) * Math.sin(Math.PI * p) ** 0.8 * Math.min(1, (1 - h) * 3));
      }
      layered(ctx, pts, widths, tiers(ramp, 0.85 * fade));
    }
  };

  const burstPaint = (ramp: Ramp, count: number, reach = 1.4): Paint => (view, me) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k;
    const a = 1 - ease.inQuad(me.t);
    const out = ease.outExpo(me.t);
    ctx.globalCompositeOperation = 'lighter';
    if (me.t < 0.25) glow(ctx, 0, 0, R * (0.6 + me.t * 2), rgbOf(ramp[3]), (0.25 - me.t) * 3);
    for (let i = 0; i < count; i++) {
      const base = me.seed + (i * TAU) / count + out * 0.8;
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 14; s++) {
        const p = s / 14;
        const rr = R * (0.3 + reach * out) * (0.82 + 0.18 * p);
        const ang = base + (5.4 / count) * p;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
        widths.push(R * 0.14 * (1 - 0.6 * out) * Math.sin(Math.PI * p) ** 0.8);
      }
      layered(ctx, pts, widths, tiers(ramp, a));
    }
    ctx.restore();
  };

  const shockPaint = (ramp: Ramp, thick = 0.08): Paint => (view, me) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k * (0.3 + 0.7 * ease.outQuart(me.t * 1.25));
    const a = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    softRing(ctx, R, R * 0.2, rgbOf(ramp[1]), 0.5 * a);
    shockArcs(ctx, R, me.t, me.seed, [[1, ramp[1], 0.55 * a], [0.45, ramp[2], 0.9 * a], [0.15, ramp[3], a]], 7, thick);
    ctx.restore();
  };

  const sealPaint = (ramp: Ramp, style: SealStyle, tiles: number, windup: number, detail = 1): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const a = clamp01(me.age / 120) * clamp01((1 - me.t) / 0.18);
    if (a <= 0.01) return;
    const R = tiles * flat(view, me.x, me.y).k * (0.85 + 0.15 * ease.outQuart(me.age / Math.max(1, windup)));
    seal(ctx, R, now, me.seed, ramp, ease.outQuart(me.age / Math.max(1, windup * 1.4)), a, style, detail);
    ctx.restore();
  };

  const stampPaint = (ramp: Ramp, style: SealStyle, detail: number): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k * (1 + 0.45 * (1 - ease.outExpo(me.age / 140)));
    seal(ctx, R, now, me.seed, ramp, ease.outQuart(me.age / 160), 1 - ease.inQuad(me.t), style, detail);
    ctx.restore();
  };

  const steadySeal = (ramp: Ramp, style: SealStyle, detail: number, seed: number): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k;
    seal(ctx, R, now, seed, ramp, 1, fadeEdges(me.t, 0.14, 0.2), style, detail);
    ctx.restore();
  };

  function slashPaint(ramp: Ramp, reverse: boolean, width = 0.34, power = 1): Paint {
    return (view, me) => {
      const ctx = view.ctx;
      const { k, turn } = flat(view, me.x, me.y);
      const R = me.r * k;
      const d = me.dir + turn;
      const sweep = ease.outExpo(me.t * 1.8);
      const fade = (1 - ease.inQuad(me.t)) * power;
      const from = reverse ? d + me.half : d - me.half;
      const span = (reverse ? -2 : 2) * me.half;
      const head = from + span * sweep;
      const tail = from + span * clamp01(sweep - 0.7 + me.t * 0.5);
      const w = R * width * (1 - 0.4 * me.t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = ramp[2];
      ctx.shadowBlur = 14;
      crescent(ctx, R, tail, head, w, [[1, ramp[0], 0.55 * fade]]);
      ctx.shadowBlur = 0;
      crescent(ctx, R, tail, head, w, [[0.62, ramp[1], 0.85 * fade], [0.34, ramp[2], 0.95 * fade], [0.13, ramp[3], fade]]);
      ctx.restore();
    };
  }

  function strikeSlash(ev: At, ramp: Ramp, reverse: boolean, life: number, width: number): void {
    kit.mark('ground', ev, life, slashPaint(ramp, reverse, width));
    kit.mark('ground', { ...ev, r: ev.r * 0.82, dir: (ev.dir ?? 0) + (reverse ? 0.18 : -0.18) }, life + 60, later(55, slashPaint(ramp, !reverse, width * 0.8, 0.55)));
    const end = (ev.dir ?? 0) + (reverse ? -1 : 1) * (ev.half ?? 1) * 0.85;
    sparks(ev.x + Math.cos(end) * ev.r * 0.9, ev.y + Math.sin(end) * ev.r * 0.9, 4, [ramp[2], ramp[3]], 5, 22, end + ((reverse ? -1 : 1) * Math.PI) / 2, 0.6);
  }

  const fireGround = (windup: number): Paint => (view, me) => {
    const ctx = view.ctx;
    const ramp = clamp01(me.age / Math.max(1, windup));
    const a = ease.outQuart(ramp) * clamp01((1 - me.t) / 0.22);
    if (a <= 0.01) return;
    const R = me.r * flat(view, me.x, me.y).k;
    const dark = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    dark.addColorStop(0, `rgba(22,8,3,${0.42 * a})`);
    dark.addColorStop(0.7, `rgba(22,8,3,${0.2 * a})`);
    dark.addColorStop(1, 'rgba(22,8,3,0)');
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const heat = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.05);
    heat.addColorStop(0, `rgba(255,200,110,${0.55 * a})`);
    heat.addColorStop(0.3, `rgba(255,120,40,${0.3 * a})`);
    heat.addColorStop(0.75, `rgba(200,50,12,${0.12 * a})`);
    heat.addColorStop(1, 'rgba(160,30,8,0)');
    ctx.fillStyle = heat;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.05, 0, TAU);
    ctx.fill();
    const pull = 0.65 + 0.35 * ease.outQuart(ramp);
    for (let i = 0; i < 14; i++) {
      const f = (i + 0.5) / 14;
      const base = me.seed * 3 + i * 2.39 + me.age / (150 + 420 * f);
      const span = 1.1 + 0.9 * (1 - f);
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 18; s++) {
        const p = s / 18;
        const rr = R * (0.16 + 0.86 * f) * (1 - 0.2 * p) * pull;
        const ang = base + span * p;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
        widths.push(R * (0.05 + 0.07 * (1 - f)) * Math.sin(Math.PI * p ** 1.3) ** 0.8);
      }
      const edge = 1 - f * 0.55;
      layered(ctx, pts, widths, [[1, '#9a240a', 0.5 * a * edge], [0.55, '#ff6a14', 0.7 * a * edge], [0.2, f < 0.45 ? '#fff0c0' : '#ffc060', 0.9 * a * edge]]);
    }
    ctx.restore();
  };

  const fireWind = (windup: number): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const R = me.r * tileScale(view);
    const age = me.age - windup;
    const charge = ease.inQuad(me.age / Math.max(1, windup));
    const grow = age < 0 ? 0 : ease.outQuart(age / 260);
    const lit = Math.max(charge, grow);
    const fade = clamp01((1 - me.t) / 0.15);
    const H = (150 + R * 0.45) * grow;
    const radius = (h: number) => R * (0.15 + 0.55 * h ** 1.4 + 0.5 * (1 - h) ** 5) * (0.5 + 0.5 * grow);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, bx, by - 16, 40 + 60 * lit, '255,180,80', 0.55 * fade);
    glow(ctx, bx, by - 20, 14 + 16 * lit, '255,246,214', 0.9 * fade);
    for (let i = 0; i < 11; i++) {
      const ang = (i / 11) * TAU + me.age / 220 + me.seed;
      const rr = R * (0.3 + 0.12 * Math.sin(i * 1.9 + me.seed)) * (0.4 + 0.6 * lit);
      const front = Math.sin(ang) > 0 ? 1 : 0.5;
      const h = (30 + 26 * Math.sin(now / 90 + i * 2.1) ** 2) * (0.5 + 0.5 * lit);
      flame(ctx, bx + Math.cos(ang) * rr, by + Math.sin(ang) * rr * 0.36, h, ['#a8280a', '#ff6a14', '#ffc060', '#fff6d8'], 0.75 * fade * front, Math.sin(now / 60 + i));
    }
    if (age < 0) return;
    for (let j = 0; j < 6; j++) {
      const f = (j / 6 + age / 1500) % 1;
      ctx.globalCompositeOperation = 'source-over';
      glow(ctx, bx + Math.sin(age / 400 + j * 1.7) * R * 0.25, by - H * (0.82 + 0.4 * f), (26 + 34 * f) * grow, '46,30,22', 0.32 * Math.min(1, f * 4) * (1 - f) * fade);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 22; j++) {
      const f = (j / 22 + age / 900) % 1;
      const ang = j * 2.4 + age / 95 + me.seed;
      const rr = radius(f) * 0.6;
      glow(ctx, bx + Math.cos(ang) * rr, by - H * f + Math.sin(ang) * rr * 0.36, (14 + 22 * f) * grow, f < 0.3 ? '255,226,160' : f < 0.65 ? '255,140,50' : '210,60,18', 0.4 * fade * Math.min(1, f * 6) * Math.min(1, (1 - f) * 3));
    }
    for (let i = 0; i < 16; i++) {
      const h0 = (i * 0.618 + age / 1300) % 1;
      const phase = i * 2.4 + me.seed;
      const span = 2.4 + 0.8 * Math.sin(i * 1.3);
      const runs: { pts: [number, number][]; widths: number[]; front: boolean }[] = [];
      for (let s = 0; s <= 20; s++) {
        const p = s / 20;
        const h = h0 + 0.3 * p;
        if (h > 1) break;
        const ang = phase + age / (100 + 60 * h) + span * p;
        const rr = radius(h);
        const wob = Math.sin(age / 180 + h * 6 + me.seed) * 12 * h;
        const pt: [number, number] = [bx + wob + Math.cos(ang) * rr, by - H * h + Math.sin(ang) * rr * 0.36];
        const w = 26 * (1 - 0.45 * h) * Math.sin(Math.PI * p) ** 0.8 * Math.min(1, h * 8) * Math.min(1, (1 - h) * 3.5) * grow;
        const front = Math.sin(ang) > -0.15;
        const last = runs[runs.length - 1];
        if (!last || last.front !== front) runs.push({ pts: last ? [last.pts[last.pts.length - 1]] : [], widths: last ? [last.widths[last.widths.length - 1]] : [], front });
        runs[runs.length - 1].pts.push(pt);
        runs[runs.length - 1].widths.push(w);
      }
      const hot = h0 < 0.35;
      for (const run of runs) {
        if (run.pts.length < 2) continue;
        const depth = run.front ? 1 : 0.42;
        layered(ctx, run.pts, run.widths, [[1, '#a02a0a', 0.38 * depth * fade], [0.55, '#ff6a14', 0.6 * depth * fade], [0.22, hot ? '#fff2c8' : '#ffb040', 0.85 * depth * fade]]);
      }
    }
  };

  const fireGust: Paint = (view, me) => {
    const ctx = view.ctx;
    const R = me.r * flat(view, me.x, me.y).k;
    const a = 1 - ease.inQuad(me.t);
    const sweep = ease.outQuart(me.t);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const base = me.seed + (i * TAU) / 3 + sweep * 2.2;
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 16; s++) {
        const p = s / 16;
        const rr = R * (0.9 + 0.1 * p);
        const ang = base + 1.3 * p;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
        widths.push(R * 0.09 * Math.sin(Math.PI * p ** 1.4) ** 0.8);
      }
      layered(ctx, pts, widths, [[1, '#a02a0a', 0.45 * a], [0.5, '#ff7a1a', 0.75 * a], [0.18, '#ffe9a8', a]]);
    }
    ctx.restore();
  };

  function fireFinale(me: Look): void {
    const at = { x: me.x, y: me.y, r: me.r };
    kit.shape('scorch', { ...at, r: me.r * 0.85 }, FIRE, 2600);
    kit.mark('ground', at, 520, burstPaint(FIRE_R, 12, 1.05));
    kit.flash(at, me.r * 1.1);
    for (let i = 0; i < 26; i++) kit.burst(me.x, me.y, 1, 6.5, pick(PUFFS), { z: 18, up: 110, life: 650, size: rand(22, 40), gravity: -60, add: true, soft: true });
    ring(me.x, me.y, me.r * 0.4, 50, 4.5, EMBERS, { add: true, life: 900, size: 4, up: 160, gravity: -40, z: 10, spin: 4 });
    kit.burst(me.x, me.y, 8, 1.4, '#4a3a32', { up: 90, life: 1500, size: 18, gravity: -40, z: 40, soft: true });
    kit.shake(8, 260);
  }

  const halo = { spent: 0, count: 8, dir: 0 };

  const swordHalo = (windup: number): Paint => (view, me) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const k = tileScale(view);
    const appear = ease.outQuart(me.age / Math.max(1, windup));
    const fade = clamp01((1 - me.t) / 0.12);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, bx, by - 34, 60 * appear, '255,220,120', 0.45 * fade);
    for (let i = halo.spent; i < halo.count; i++) {
      const a = (i / halo.count) * TAU + me.age / 700;
      const rx = 1.25 * k * appear;
      const x = bx + Math.cos(a) * rx;
      const y = by - 30 - 18 * appear + Math.sin(a) * rx * 0.5;
      const sa = Math.atan2(Math.sin(a) * 0.5 - 0.55, Math.cos(a));
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, y, 24, '255,214,110', 0.5 * fade);
      ctx.globalCompositeOperation = 'source-over';
      sword(ctx, x, y, sa, 44, appear * fade);
    }
  };

  const flyingSword: Paint = (view, me) => {
    const ctx = view.ctx;
    const f = ease.outExpo(me.t * 1.4) * 1.15;
    const wx = me.x + Math.cos(me.dir) * me.r * f;
    const wy = me.y + Math.sin(me.dir) * me.r * f;
    const x = view.sx(wx, wy);
    const y = view.sy(wx, wy) - 30;
    const sa = screenAngle(view, me.dir);
    const fade = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    taper(ctx, x, y, sa, [[110, 8, GOLD_R[1], 0.4 * fade], [84, 3.6, GOLD_R[2], 0.85 * fade], [60, 1.4, '#ffffff', fade]]);
    glow(ctx, x, y, 26, '255,226,140', 0.7 * fade);
    ctx.globalCompositeOperation = 'source-over';
    sword(ctx, x, y, sa, 50, fade);
  };

  const crossLight: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const y = view.sy(me.x, me.y) - 26;
    const L = me.r * tileScale(view) * 0.9 * ease.outExpo(me.t * 3);
    const a = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    for (const ang of [screenAngle(view, me.dir + Math.PI / 4), screenAngle(view, me.dir - Math.PI / 4)]) {
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 16; s++) {
        const p = s / 16;
        pts.push([x + Math.cos(ang) * L * (p * 2 - 1), y + Math.sin(ang) * L * (p * 2 - 1)]);
        widths.push(24 * Math.sin(Math.PI * p) ** 1.5 * (1 - 0.5 * me.t));
      }
      layered(ctx, pts, widths, tiers(GOLD_R, a));
    }
    glow(ctx, x, y, 70 * a, '255,240,190', a);
  };

  function crossFinale(me: Look): void {
    const at = { x: me.x, y: me.y, r: me.r * 1.15 };
    kit.mark('ground', { ...at, dir: halo.dir + Math.PI / 4, half: 1.15 }, 460, slashPaint(GOLD_R, false, 0.3));
    kit.mark('ground', { ...at, dir: halo.dir - Math.PI / 4, half: 1.15 }, 460, slashPaint(GOLD_R, true, 0.3));
    kit.mark('ground', { ...at, r: me.r * 1.3 }, 560, shockPaint(GOLD_R));
    kit.mark('air', { ...at, dir: halo.dir }, 340, crossLight);
    kit.flash(at, me.r * 0.9);
    for (let i = 0; i < 24; i++) kit.burst(me.x, me.y, 1, 5, pick(SPARKS), { add: true, life: 760, size: rand(2.5, 4.6), up: 280, gravity: 440, z: 30 });
    sparks(me.x, me.y, 14, SPARKS, 9, 30);
    kit.shake(7, 240);
  }

  const skyShot: Paint = (view, me) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const f = ease.outQuart(me.t * 1.25);
    const y = by - 30 - 300 * f;
    ctx.globalCompositeOperation = 'lighter';
    taper(ctx, bx, y, -Math.PI / 2, [[140 * f + 20, 8, LEAF[0], 0.55], [110 * f + 16, 4, LEAF[2], 0.9], [80 * f + 10, 1.6, '#ffffff', 1]]);
    glow(ctx, bx, y, 26, '230,255,190', 0.9);
    arrow(ctx, bx, y, -Math.PI / 2, 26, LEAF[1], clamp01((0.8 - me.t) * 4));
    if (me.t > 0.7) {
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, bx, by - 330, (110 * (me.t - 0.7)) / 0.3, '220,255,170', (1 - me.t) * 3);
    }
  };

  const skySeal = (windup: number): Paint => (view, me, now) => {
    const age = me.age - windup * 0.8;
    if (age < 0) return;
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const cy = view.sy(me.x, me.y) - 300;
    const fade = clamp01((1 - me.t) / 0.2);
    ctx.save();
    ctx.translate(bx, cy);
    ctx.scale(1, 0.32);
    seal(ctx, 175, now, 3, LEAF_GOLD, ease.outQuart(age / 380), fade, 'leaf', 0.9);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(bx, cy + 120);
    ctx.scale(1, 1.7);
    glow(ctx, 0, 0, 150, '220,255,170', 0.12 * fade * ease.outQuart(age / 380));
    ctx.restore();
  };

  const fallingArrow: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const gy = view.sy(me.x, me.y);
    const drop = 0.42;
    const lean = ((me.seed % 1) - 0.5) * 0.5;
    const ang = Math.PI / 2 + lean;
    if (me.t < drop) {
      const f = ease.inQuad(me.t / drop);
      const hx = x - Math.cos(ang) * 320 * (1 - f);
      const hy = gy - 4 - Math.sin(ang) * 320 * (1 - f);
      ctx.globalCompositeOperation = 'lighter';
      taper(ctx, hx, hy, ang, [[150, 7, LEAF[1], 0.35], [110, 3, LEAF[2], 0.8], [70, 1.2, '#ffffff', 0.9]]);
      glow(ctx, hx, hy, 16, '235,255,200', 0.8);
      arrow(ctx, hx, hy, ang, 26, LEAF[1]);
      return;
    }
    const f = (me.t - drop) / (1 - drop);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, gy - 6, 46 * (1 - f * 0.5), '230,255,190', (1 - f) * 0.9);
    arrow(ctx, x, gy - 2, ang, 22, LEAF[1], 1 - f * f);
  };

  const talismanBurst: Paint = (view, me) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const k = tileScale(view);
    const o = ease.outQuart(me.t * 1.6);
    const lift = me.t > 0.6 ? ease.inQuad((me.t - 0.6) / 0.4) * 320 : 0;
    const fade = clamp01((1 - me.t) / 0.25);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + me.age / 500;
      const x = bx + Math.cos(a) * 1.5 * k * o;
      const y = by - 40 - 30 * o + Math.sin(a) * 0.75 * k * o - lift;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, y, 18, '140,190,255', 0.6 * fade);
      if (lift > 0) taper(ctx, x, y, -Math.PI / 2, [[lift * 0.5 + 10, 5, BLUE[1], 0.4 * fade], [lift * 0.35 + 8, 2, BLUE[3], 0.8 * fade]]);
      ctx.globalCompositeOperation = 'source-over';
      talisman(ctx, x, y, Math.sin(me.age / 120 + i) * 0.4, 1.2, fade);
    }
  };

  const crackle: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const y = view.sy(me.x, me.y) - 30;
    for (let i = 0; i < 3; i++) {
      const a = rand(0, TAU);
      const l = rand(26, 54);
      bolt(ctx, x + Math.cos(a) * 10, y + Math.sin(a) * 6, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.6, 0.4 + 0.6 * me.t, BOLT_RAMP, 7, 0);
    }
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, 30 + 30 * me.t, '120,170,255', 0.5);
  };

  const skyBolt: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const gy = view.sy(me.x, me.y);
    const fade = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, gy - 74, 24, '255,220,140', 0.6 * fade);
    ctx.globalCompositeOperation = 'source-over';
    talisman(ctx, x, gy - 74 - 16 * me.t, me.age / 90, 1.35, clamp01((1 - me.t) / 0.3));
    if (me.t < 0.55) {
      const a = 1 - me.t / 0.55;
      const top = ((me.seed % 1) - 0.5) * 90;
      bolt(ctx, x + top, gy - 470, x, gy - 4, a, BOLT_RAMP, 22, 3);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, gy - 10, 26 + 56 * a, '170,210,255', a);
    }
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, gy - 8, 46, '200,230,255', fade * 0.5);
  };

  const bolts = new Map<number, { ox: number; oy: number; hx: number; hy: number; seen: number }>();

  function drawLance(view: View, b: { ox: number; oy: number; hx: number; hy: number }, alpha: number): void {
    const ctx = view.ctx;
    const ax = view.sx(b.ox, b.oy);
    const ay = view.sy(b.ox, b.oy) - 26;
    const hx = view.sx(b.hx, b.hy);
    const hy = view.sy(b.hx, b.hy) - 26;
    bolt(ctx, ax, ay, hx, hy, alpha, BOLT_RAMP, 14, 3);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hx, hy, 32, '150,210,255', alpha);
    glow(ctx, hx, hy, 12, '255,255,255', alpha);
    taper(ctx, hx, hy, Math.atan2(hy - ay, hx - ax), [[28, 7, GOLD.color, 0.9 * alpha], [18, 2.6, '#ffffff', alpha]]);
    ctx.restore();
  }

  const chargeOrb: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const y = view.sy(me.x, me.y) - 34;
    const g = ease.outQuart(me.t);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, 20 + 54 * g, '120,180,255', 0.8);
    glow(ctx, x, y, 8 + 12 * g, '255,255,255', 1);
    for (let i = 0; i < 4; i++) {
      const a = rand(0, TAU);
      const l = 30 + 44 * g;
      bolt(ctx, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.7, 0.85, BOLT_RAMP, 7, 0);
    }
  };

  const lotus = { pulse: -1e9 };

  function petals(ctx: CanvasRenderingContext2D, n: number, len: number, wid: number, spin: number, alpha: number): void {
    const r0 = len * 0.12;
    const shape = (s: number) => {
      ctx.beginPath();
      ctx.moveTo(r0, 0);
      ctx.quadraticCurveTo(r0 + len * 0.5, -wid * s, r0 + len * (0.4 + 0.6 * s), 0);
      ctx.quadraticCurveTo(r0 + len * 0.5, wid * s, r0, 0);
    };
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate(spin + (i / n) * TAU);
      [1, 0.72, 0.45].forEach((s, j) => {
        shape(s);
        ctx.globalAlpha = alpha * [0.55, 0.7, 0.9][j];
        ctx.fillStyle = SPIRIT[j];
        ctx.fill();
      });
      shape(1);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = GOLD.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  const lotusBed = (windup: number): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const { k, turn } = flat(view, me.x, me.y);
    const R = me.r * k;
    const open = ease.outQuart(me.age / Math.max(1, windup + 200));
    const fade = clamp01((1 - me.t) / 0.15);
    const beat = Math.exp(-Math.max(0, now - lotus.pulse) / 220);
    const spin = me.age / 5000 + turn;
    ctx.globalCompositeOperation = 'lighter';
    const pool = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
    pool.addColorStop(0, `rgba(120,255,220,${(0.28 + 0.25 * beat) * fade})`);
    pool.addColorStop(1, 'rgba(40,200,170,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    petals(ctx, 8, R * 0.62 * open, R * 0.17, spin, fade * (0.75 + 0.25 * beat));
    petals(ctx, 8, R * 0.4 * open, R * 0.13, spin + TAU / 16, fade * (0.8 + 0.2 * beat));
    softRing(ctx, R * 0.98, R * 0.06, rgbOf(SPIRIT[1]), (0.35 + 0.4 * beat) * fade);
    shockArcs(ctx, R, 0.3, me.seed + me.age / 3000, [[1, SPIRIT[1], 0.4 * fade], [0.4, GOLD_R[2], (0.5 + 0.4 * beat) * fade]], 8, 0.05);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, view.sx(me.x, me.y), view.sy(me.x, me.y) - 6, 40 + 30 * beat, '255,236,170', 0.7 * fade);
    ctx.restore();
  };

  const lotusFlames = (windup: number): Paint => (view, me, now) => {
    const ctx = view.ctx;
    const bx = view.sx(me.x, me.y);
    const by = view.sy(me.x, me.y);
    const R = me.r * tileScale(view);
    const open = ease.outQuart(me.age / Math.max(1, windup + 200));
    const fade = clamp01((1 - me.t) / 0.15);
    const beat = Math.exp(-Math.max(0, now - lotus.pulse) / 220);
    const spin = me.age / 5000 + flatTurn(view);
    const tip = R * 0.62 * open * 1.12;
    for (let i = 0; i < 8; i++) {
      const a = spin + (i / 8) * TAU;
      const x = bx + Math.cos(a) * tip;
      const y = by + Math.sin(a) * tip * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, y - 10, 24 * (1 + beat * 0.5), '80,255,210', 0.55 * fade);
      flame(ctx, x, y, 26 * open * (1 + 0.3 * beat), ['#1a8a7a', '#2fc8a8', '#a8ffe8', '#fff6c8'], fade, Math.sin(now / 70 + i * 1.7));
    }
  };

  function lotusFinale(me: Look): void {
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * TAU;
      kit.burst(me.x + Math.cos(a) * me.r * 0.5, me.y + Math.sin(a) * me.r * 0.5, 1, 0, pick(SPIRIT.slice(1)), { add: true, soft: true, life: 1000, size: rand(6, 11), up: 120, gravity: -60, z: 6, vx: Math.cos(a) * 2.4, vy: Math.sin(a) * 2.4 });
    }
    kit.mark('ground', { x: me.x, y: me.y, r: me.r * 1.1 }, 560, shockPaint(SPIRIT));
    kit.mark('ground', { x: me.x, y: me.y, r: me.r * 0.8 }, 520, burstPaint(SPIRIT, 10, 0.9));
    kit.flash(me, 1.6);
    kit.shake(3, 140);
  }

  let danFlip = false;
  let dan2Flip = false;

  function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, alpha: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    for (let q = 0; q < 2; q++) {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.16, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
  }

  const lastFan = new Map<string, number>();
  const prevPos = new Map<number, { x: number; y: number; at: number }>();

  const wake: Paint = (view, me) => {
    const ctx = view.ctx;
    const { k, turn } = flat(view, me.x, me.y);
    const back = me.dir + turn + Math.PI;
    const len = 1.3 * k * (0.5 + 0.5 * ease.outQuart(me.t));
    const a = 1 - me.t;
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const ang = back + side * (0.35 + 0.3 * me.t);
      const pts: [number, number][] = [];
      const widths: number[] = [];
      for (let s = 0; s <= 8; s++) {
        const p = s / 8;
        pts.push([Math.cos(ang) * len * p, Math.sin(ang) * len * p]);
        widths.push(k * 0.16 * (1 - 0.5 * me.t) * Math.sin(Math.PI * p ** 0.7) ** 0.8);
      }
      layered(ctx, pts, widths, tiers(GOLD_R, a * 0.9));
    }
    ctx.restore();
  };

  const chain: { x: number; y: number; at: number }[] = [];

  const arcsOut: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const y = view.sy(me.x, me.y) - 8;
    const k = tileScale(view);
    for (let i = 0; i < 6; i++) {
      const a = me.seed + (i * TAU) / 6 + rand(-0.2, 0.2);
      const l = me.r * k * (0.4 + 0.6 * me.t);
      bolt(ctx, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5, 1 - me.t, BOLT_RAMP, 8, 0);
    }
  };

  const chainBolt: Paint = (view, me) => {
    const ax = view.sx(me.x, me.y);
    const ay = view.sy(me.x, me.y) - 12;
    const ex = me.x + Math.cos(me.dir) * me.r;
    const ey = me.y + Math.sin(me.dir) * me.r;
    bolt(view.ctx, ax, ay, view.sx(ex, ey), view.sy(ex, ey) - 12, 1 - me.t, ['#ff9a20', '#8fd8ff', '#ffffff'], 16, 2);
  };

  const heavenBolt: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const gy = view.sy(me.x, me.y);
    const a = 1 - ease.inQuad(me.t);
    for (let i = 0; i < 2; i++) bolt(ctx, x + (((me.seed * (i + 1)) % 1) - 0.5) * 140, gy - 480, x + rand(-6, 6), gy - 4, a, GOLD_BOLT, 26, 3);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, gy - 20, 90 * a, '255,220,140', 0.8 * a);
  };

  const firePillar: Paint = (view, me, now) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const gy = view.sy(me.x, me.y);
    const rise = ease.outQuart(me.t * 2);
    const fade = 1 - ease.inQuad(me.t);
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 14; j++) {
      const f = j / 13;
      const y = gy - f * 190 * rise;
      const px = x + Math.sin(now / 60 + j * 1.3) * 7 * f;
      glow(ctx, px, y, (30 - f * 14) * (1 - me.t * 0.5), f < 0.3 ? '255,240,190' : f < 0.65 ? '255,160,60' : '230,70,20', 0.7 * fade * (1 - f * 0.4));
    }
  };

  const lightBeam: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const gy = view.sy(me.x, me.y);
    const a = fadeEdges(me.t, 0.2, 0.5);
    const grad = ctx.createLinearGradient(0, gy - 150, 0, gy);
    grad.addColorStop(0, 'rgba(255,230,150,0)');
    grad.addColorStop(1, `rgba(255,240,190,${0.8 * a})`);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(x - 3, gy - 150, 6, 150);
    glow(ctx, x, gy - 4, 16, '255,230,150', a);
  };

  const trails = new Map<number, [number, number][]>();

  function trail(id: number, x: number, y: number, keep: number): [number, number][] {
    let tr = trails.get(id);
    if (!tr) trails.set(id, (tr = []));
    tr.push([x, y]);
    if (tr.length > keep) tr.shift();
    return tr;
  }

  function spiritFlame(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, now: number, gold: boolean): void {
    const tr = trail(id, x, y, gold ? 9 : 6);
    ctx.globalCompositeOperation = 'lighter';
    if (tr.length > 1) {
      const widths = tr.map((_, i) => (gold ? 16 : 11) * (i / (tr.length - 1)) ** 1.2);
      layered(ctx, tr, widths, gold ? [[1, SPIRIT[0], 0.35], [0.55, SPIRIT[1], 0.6], [0.2, GOLD.color, 0.8]] : [[1, SPIRIT[0], 0.3], [0.5, SPIRIT[1], 0.55], [0.18, SPIRIT[2], 0.75]]);
    }
    glow(ctx, x, y, gold ? 26 : 20, '80,255,210', 0.55);
    flame(ctx, x, y + 4, gold ? 24 : 18, gold ? ['#1a8a7a', '#2fc8a8', '#a8ffe8', '#fff6c8'] : ['#0e5a52', '#2fc8a8', '#a8ffe8', '#f0fff8'], 0.95, Math.sin(now / 60 + id));
  }

  function shotArrow(view: View, s: { x: number; y: number; angle: number }, ramp: Ramp, fletch: string, len: number, trailLen: number, glowRgb: string): void {
    const ctx = view.ctx;
    ctx.globalCompositeOperation = 'lighter';
    taper(ctx, s.x - Math.cos(s.angle) * len * 0.6, s.y - Math.sin(s.angle) * len * 0.6, s.angle, [[trailLen, 5, ramp[0], 0.4], [trailLen * 0.75, 2.4, ramp[1], 0.75], [trailLen * 0.5, 1, ramp[3], 0.9]]);
    glow(ctx, s.x, s.y, 12, glowRgb, 0.5);
    arrow(ctx, s.x, s.y, s.angle, len, fletch);
  }

  const handlers: Record<string, Art> = {
    dan: {
      strike(ev) {
        danFlip = !danFlip;
        strikeSlash(ev, BLADE, danFlip, 220, 0.3);
      },
    },
    hoe: {
      strike(ev) {
        kit.mark('ground', ev, 420, swirlPaint(BLADE, 8, 2.4));
        kit.shape('whirl', { ...ev, dir: rand(0, TAU) }, { color: BLADE[1], core: BLADE[3] }, 360, true);
        ring(ev.x, ev.y, ev.r, 10, 2, DUST, { life: 520, size: 10, up: 30, gravity: -10, z: 2, soft: true });
        sparks(ev.x, ev.y, 8, [BLADE[2], BLADE[3]], 7, 20);
        kit.shake(1.5, 80);
      },
    },
    yuseong: {
      shot(view, s) {
        shotArrow(view, s, LEAF, '#6fcf7a', 22, 46, '210,255,200');
        if (s.fresh) sparks(s.wx, s.wy, 2, LEAF.slice(2), 3, 26);
      },
    },
    sansi: {
      shot(view, s, now) {
        shotArrow(view, s, LEAF, '#6fcf7a', 20, 38, '210,255,200');
        if (s.fresh && now - (lastFan.get('sansi') ?? -1e9) > 90) {
          lastFan.set('sansi', now);
          kit.mark('ground', { x: s.wx, y: s.wy, r: 0.9 }, 260, shockPaint(LEAF, 0.06));
        }
      },
    },
    gwantong: {
      shot(view, s) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        taper(ctx, s.x, s.y, s.angle, [[110, 9, CYAN[0], 0.4], [86, 4.5, CYAN[1], 0.8], [60, 1.6, CYAN[3], 1]]);
        glow(ctx, s.x, s.y, 20, '150,230,255', 0.8);
        arrow(ctx, s.x, s.y, s.angle, 26, '#7fe0ff', 1, '#e8fbff');
        if (s.fresh) kit.mark('ground', { x: s.wx, y: s.wy, r: 1 }, 260, shockPaint(CYAN, 0.06));
        if (Math.random() < 0.4) kit.burst(s.wx, s.wy, 1, 1, CYAN[2], { add: true, life: 260, size: 2, up: 40, z: 26, streak: 0.03 });
      },
    },
    yeongtan: {
      strike(ev) {
        kit.mark('ground', ev, 380, burstPaint(BLUE, 8, 1));
        kit.mark('ground', { ...ev, r: ev.r * 1.1 }, 420, shockPaint(BLUE, 0.07));
        scatter(ev, 4, BLUE.slice(1), { add: true, soft: true, life: 700, size: rand(5, 8), up: 80, gravity: -60, z: 10 });
        sparks(ev.x, ev.y, 6, ZAP, 6, 16);
      },
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        taper(ctx, s.x, s.y, s.angle, [[30, 7, BLUE[0], 0.45], [22, 3, BLUE[2], 0.85]]);
        glow(ctx, s.x, s.y, 18, '110,170,255', 0.85);
        glow(ctx, s.x, s.y, 7, '240,250,255', 1);
        for (let i = 0; i < 2; i++) {
          const a = now / 80 + s.id + i * Math.PI;
          glow(ctx, s.x + Math.cos(a) * 9, s.y + Math.sin(a) * 4, 4, '190,230,255', 1);
        }
        if (Math.random() < 0.35) kit.burst(s.wx, s.wy, 1, 0.3, BLUE[2], { add: true, life: 320, size: 2.2, up: 20, z: 26, gravity: 20 });
      },
    },
    pokbu: {
      strike(ev) {
        kit.mark('ground', ev, 420, burstPaint(FIRE_R, 9, 1));
        kit.shape('scorch', { ...ev, r: ev.r * 0.6 }, FIRE, 1400);
        ring(ev.x, ev.y, ev.r * 0.4, 12, 2.6, EMBERS, { add: true, life: 600, size: 3, up: 180, gravity: 120, z: 10 });
        kit.burst(ev.x, ev.y, 4, 1.2, '#4a3a32', { soft: true, life: 1100, size: 14, up: 60, gravity: -30, z: 18 });
        sparks(ev.x, ev.y, 6, EMBERS, 6, 14);
        kit.shake(3, 140);
      },
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, s.x, s.y, 18, '255,170,80', 0.6);
        ctx.globalCompositeOperation = 'source-over';
        talisman(ctx, s.x, s.y, now / 90 + s.id, 1, 1);
        if (Math.random() < 0.5) kit.burst(s.wx, s.wy, 1, 0.4, pick(EMBERS), { add: true, life: 320, size: 2.4, up: 30, z: 26 });
      },
    },
    jeonghwa: {
      strike(ev) {
        kit.mark('ground', ev, 1100, steadySeal(PURE, 'trigram', 0.6, 11));
        kit.mark('ground', { ...ev, r: ev.r * 0.9 }, 480, shockPaint(PURE, 0.05));
        scatter(ev, 3, PURE.slice(1), { add: true, soft: true, life: 900, size: rand(4, 7), up: 50, gravity: -50, z: 2 });
      },
    },
    gwebong: {
      shot(view, s, now) {
        spiritFlame(view.ctx, s.id, s.x, s.y, now, false);
        if (Math.random() < 0.2) kit.burst(s.wx, s.wy, 1, 0.3, pick(SPIRIT), { add: true, soft: true, life: 600, size: 4, up: 40, z: 30, gravity: -40 });
      },
    },
    dan2: {
      strike(ev) {
        dan2Flip = !dan2Flip;
        strikeSlash(ev, GOLD_R, dan2Flip, 240, 0.34);
        const end = (ev.dir ?? 0) + (dan2Flip ? -1 : 1) * (ev.half ?? 1) * 0.9;
        kit.shape('streak', { x: ev.x + Math.cos(end) * ev.r * 0.7, y: ev.y + Math.sin(end) * ev.r * 0.7, r: 1.4, dir: end }, GOLD, 200, true);
      },
    },
    hoe2: {
      strike(ev) {
        kit.mark('ground', ev, 480, swirlPaint(GOLD_R, 11));
        kit.mark('air', ev, 480, risePaint(GOLD_R, 7, 130));
        kit.shape('whirl', { ...ev, dir: rand(0, TAU) }, { color: GOLD_R[1], core: GOLD_R[3] }, 380, true);
        ring(ev.x, ev.y, ev.r, 12, 2.2, DUST, { life: 620, size: 12, up: 30, gravity: -10, z: 2, soft: true });
        sparks(ev.x, ev.y, 10, SPARKS, 8, 22);
        kit.shake(2, 90);
      },
    },
    yuseong2: {
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        taper(ctx, s.x, s.y, s.angle, [[96, 8, GOLD_R[0], 0.45], [72, 3.8, GOLD_R[2], 0.9], [46, 1.6, '#ffffff', 1]]);
        glow(ctx, s.x, s.y, 22, '255,220,120', 0.9);
        arrow(ctx, s.x, s.y, s.angle, 24, GOLD.color, 1, '#fff6d0');
        ctx.globalCompositeOperation = 'lighter';
        sparkle(ctx, s.x + Math.cos(s.angle) * 8, s.y + Math.sin(s.angle) * 8, 11, now / 120 + s.id, 1);
        if (s.fresh) sparks(s.wx, s.wy, 4, SPARKS, 4, 26);
        if (Math.random() < 0.45) kit.burst(s.wx, s.wy, 1, 0.4, pick(SPARKS), { add: true, life: 380, size: 2.2, up: 30, z: 26, gravity: 40 });
      },
    },
    sansi2: {
      shot(view, s, now) {
        shotArrow(view, s, LEAF_GOLD, GOLD.color, 22, 52, '255,236,150');
        if (s.fresh && now - (lastFan.get('sansi2') ?? -1e9) > 90) {
          lastFan.set('sansi2', now);
          kit.mark('ground', { x: s.wx, y: s.wy, r: 1.8 }, 340, shockPaint(LEAF_GOLD, 0.07));
          kit.mark('ground', { x: s.wx, y: s.wy, r: 1.2 }, 300, burstPaint(LEAF_GOLD, 12, 0.8));
        }
      },
    },
    gwantong2: {
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        taper(ctx, s.x, s.y, s.angle, [[180, 15, GOLD_R[0], 0.35], [150, 8, GOLD_R[1], 0.7], [110, 3.6, GOLD_R[2], 1], [70, 1.4, '#ffffff', 1]]);
        glow(ctx, s.x, s.y, 32, '255,220,120', 0.8);
        taper(ctx, s.x + Math.cos(s.angle) * 12, s.y + Math.sin(s.angle) * 12, s.angle, [[26, 7, '#ffffff', 1]]);
        if (s.fresh) {
          kit.mark('ground', { x: s.wx, y: s.wy, r: 1.4 }, 320, shockPaint(GOLD_R));
          kit.shake(2, 80);
        }
        const prev = prevPos.get(s.id);
        if (!prev || now - prev.at > 45) {
          if (prev) kit.mark('ground', { x: s.wx, y: s.wy, r: 1, dir: Math.atan2(s.wy - prev.y, s.wx - prev.x) }, 340, wake);
          prevPos.set(s.id, { x: s.wx, y: s.wy, at: now });
        }
        if (Math.random() < 0.6) kit.burst(s.wx, s.wy, 1, 1.4, pick(SPARKS), { add: true, life: 300, size: 2, up: 60, z: 26, streak: 0.04 });
      },
    },
    yeongtan2: {
      strike(ev) {
        kit.mark('ground', ev, 420, burstPaint(BLUE, 10, 1.1));
        kit.mark('ground', { ...ev, r: ev.r * 1.1 }, 460, shockPaint(BLUE));
        kit.mark('air', ev, 260, arcsOut);
        sparks(ev.x, ev.y, 10, ZAP, 7, 18);
        const now = kit.now();
        let links = 0;
        for (const c of chain) {
          const d = Math.hypot(c.x - ev.x, c.y - ev.y);
          if (now - c.at > 220 || d < 0.5 || d > 6 || links >= 2) continue;
          kit.mark('air', { x: c.x, y: c.y, r: d, dir: Math.atan2(ev.y - c.y, ev.x - c.x) }, 200, chainBolt);
          links++;
        }
        chain.push({ x: ev.x, y: ev.y, at: now });
        while (chain.length > 8) chain.shift();
        kit.shake(2, 80);
      },
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        taper(ctx, s.x, s.y, s.angle, [[38, 7, BLUE[0], 0.5], [28, 2.6, BLUE[3], 0.9]]);
        glow(ctx, s.x, s.y, 22, '120,180,255', 0.85);
        glow(ctx, s.x, s.y, 10, '255,240,190', 1);
        for (let i = 0; i < 2; i++) {
          const a = now / 70 + s.id + i * Math.PI;
          glow(ctx, s.x + Math.cos(a) * 11, s.y + Math.sin(a) * 5, 5, '255,216,74', 1);
        }
        if (Math.random() < 0.4) kit.burst(s.wx, s.wy, 1, 0.3, BLUE[2], { add: true, life: 320, size: 2.4, up: 20, z: 26, gravity: 20 });
      },
    },
    pokbu2: {
      strike(ev) {
        kit.mark('ground', ev, 480, burstPaint(FIRE_R, 12, 1));
        kit.mark('ground', { ...ev, r: ev.r * 1.1 }, 460, shockPaint(GOLD_R));
        kit.shape('scorch', { ...ev, r: ev.r * 0.6 }, FIRE, 2200);
        kit.mark('air', ev, 300, heavenBolt);
        kit.mark('air', ev, 560, firePillar);
        ring(ev.x, ev.y, ev.r * 0.5, 22, 3, EMBERS, { add: true, life: 800, size: 3.6, up: 220, gravity: 120, z: 10 });
        kit.burst(ev.x, ev.y, 8, 1.5, '#4a3a30', { soft: true, life: 1300, size: 16, up: 60, gravity: -30, z: 18 });
        kit.burst(ev.x, ev.y, 10, 4, '#2a1e18', { life: 700, size: 4, up: 240, gravity: 520, z: 8 });
        sparks(ev.x, ev.y, 10, EMBERS, 9, 16);
        kit.flash(ev, ev.r * 0.5);
        kit.shake(7, 200);
      },
      shot(view, s, now) {
        const ctx = view.ctx;
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, s.x, s.y, 26, '255,200,90', 0.75);
        ctx.globalCompositeOperation = 'source-over';
        talisman(ctx, s.x, s.y, now / 90 + s.id, 1.25, 1);
        if (Math.random() < 0.5) kit.burst(s.wx, s.wy, 1, 0.5, pick(EMBERS), { add: true, life: 360, size: 2.6, up: 40, z: 26 });
      },
    },
    jeonghwa2: {
      strike(ev) {
        kit.mark('ground', ev, 700, steadySeal(GOLD_R, 'trigram', 1, 7));
        kit.mark('ground', { ...ev, r: ev.r * 0.95 }, 520, shockPaint(GOLD_R, 0.05));
        scatter(ev, 4, GOLD_R.slice(2), { add: true, soft: true, life: 1000, size: rand(5, 9), up: 60, gravity: -40, z: 2 });
        if (Math.random() < 0.35) {
          const a = Math.random() * TAU;
          const d = ev.r * Math.sqrt(Math.random());
          kit.mark('air', { x: ev.x + Math.cos(a) * d, y: ev.y + Math.sin(a) * d, r: 0 }, 420, lightBeam);
        }
      },
    },
    gwebong2: {
      shot(view, s, now) {
        spiritFlame(view.ctx, s.id, s.x, s.y, now, true);
        if (Math.random() < 0.3) kit.burst(s.wx, s.wy, 1, 0.3, pick(SPIRIT), { add: true, soft: true, life: 700, size: 5, up: 50, z: 30, gravity: -40 });
      },
    },
    hwaryun: {
      cast(ev) {
        const { windup, seq } = timing('hwaryun');
        kit.field('hwaryun', ev, windup + seq + 120, { ground: fireGround(windup), air: fireWind(windup), end: fireFinale });
        ring(ev.x, ev.y, ev.r * 1.1, 30, -ev.r * 2.4, EMBERS, { add: true, life: windup + 150, size: 3.6, up: 40, gravity: -30, z: 8, spin: 2.5 });
        kit.shake(2, windup);
      },
      strike(ev) {
        kit.follow('hwaryun', ev.x, ev.y);
        kit.mark('ground', ev, 320, fireGust);
        ring(ev.x, ev.y, ev.r, 12, 1.2, EMBERS, { add: true, life: 800, size: 3.6, up: 140, gravity: -40, z: 10, spin: 5.5 });
        if (first('hwaryun')) {
          kit.flash(ev, ev.r * 0.6);
          kit.shake(5, 160);
        }
      },
    },
    cheongeom: {
      cast(ev) {
        const { windup, seq, volleys } = timing('cheongeom');
        halo.spent = 0;
        halo.count = volleys;
        halo.dir = ev.dir ?? 0;
        kit.field('cheongeom', ev, windup + seq + 160, { ground: sealPaint(GOLD_R, 'sword', 1.9, windup), air: swordHalo(windup), end: crossFinale });
        kit.mark('ground', { ...ev, r: 2.6 }, windup, inSwirl(GOLD_R));
        kit.shake(2, windup);
      },
      strike(ev) {
        kit.follow('cheongeom', ev.x, ev.y);
        halo.spent++;
        halo.dir = ev.dir ?? 0;
        const dir = halo.dir + rand(-0.25, 0.25);
        kit.mark('ground', { ...ev, dir }, 280, slashPaint(GOLD_R, halo.spent % 2 === 0, 0.3));
        kit.mark('air', { ...ev, dir }, 260, flyingSword);
        for (let i = 0; i < 3; i++) {
          const a = dir + rand(-1, 1) * (ev.half ?? 1);
          sparks(ev.x + Math.cos(a) * ev.r * 0.9, ev.y + Math.sin(a) * ev.r * 0.9, 2, SPARKS, 6, 22);
        }
        if (first('cheongeom')) {
          kit.flash(ev, 1.6);
          kit.shake(4, 140);
        } else kit.shake(2, 80);
      },
    },
    mansi: {
      cast(ev) {
        const { windup, seq } = timing('mansi');
        kit.mark('air', ev, windup + 120, skyShot);
        kit.field('mansi', ev, windup + seq + 300, { air: skySeal(windup) });
        kit.mark('ground', { ...ev, r: 2.2 }, windup, inSwirl(LEAF_GOLD));
        kit.shake(2, windup);
      },
      strike(ev) {
        kit.mark('air', ev, 420, fallingArrow);
        kit.mark('ground', { ...ev, r: ev.r * 1.2 }, 560, later(170, shockPaint(LEAF_GOLD, 0.07)));
        for (let i = 0; i < 2; i++) {
          const d = rand(40, 140);
          kit.mark('air', { x: ev.x + rand(-0.9, 0.9), y: ev.y + rand(-0.9, 0.9), r: 0.5 }, 420 + d, later(d, fallingArrow));
        }
        kit.burst(ev.x, ev.y, 2, 0.8, '#7a6a50', { soft: true, life: 700, size: 12, up: 30, gravity: -10, z: 4 });
        sparks(ev.x, ev.y, 3, LEAF_GOLD.slice(2), 5, 6);
        if (first('mansi', 90)) kit.shake(2, 80);
      },
    },
    bongma: {
      cast(ev) {
        const { windup, seq } = timing('bongma');
        kit.mark('air', ev, windup + 260, talismanBurst);
        kit.mark('air', ev, windup, crackle);
        kit.field('bongma', ev, windup + seq + 200, { ground: sealPaint(BLUE, 'thunder', 1.9, windup) });
        kit.mark('ground', { ...ev, r: 2.6 }, windup, inSwirl(BLUE));
        kit.shake(2, windup);
      },
      strike(ev) {
        kit.follow('bongma', ev.x, ev.y);
        kit.mark('air', ev, 420, skyBolt);
        kit.mark('ground', ev, 640, stampPaint(STAMP, 'thunder', 0.45));
        kit.shape('scorch', { ...ev, r: ev.r * 0.6 }, FIRE, 1400);
        sparks(ev.x, ev.y, 10, ZAP, 8, 10);
        if (first('bongma', 150)) kit.shake(5, 150);
      },
    },
    noejeong: {
      cast(ev) {
        const { windup } = timing('noejeong');
        kit.mark('air', ev, windup + 80, chargeOrb);
        kit.mark('ground', { ...ev, r: 2.6 }, windup, inSwirl(BLUE));
        kit.shake(2, windup);
      },
      shot(view, s, now) {
        let b = bolts.get(s.id);
        if (!b) {
          b = { ox: s.wx, oy: s.wy, hx: s.wx, hy: s.wy, seen: now };
          bolts.set(s.id, b);
          kit.flash({ x: s.wx, y: s.wy, r: 1 }, 1.2);
          kit.shake(4, 120);
        }
        b.hx = s.wx;
        b.hy = s.wy;
        b.seen = now;
        drawLance(view, b, 1);
        if (Math.random() < 0.5) kit.burst(s.wx, s.wy, 1, 1.5, pick(ZAP), { add: true, life: 260, size: 2.4, up: 60, z: 26, streak: 0.04 });
      },
    },
    yeonhwa: {
      cast(ev) {
        const { windup, seq } = timing('yeonhwa');
        kit.field('yeonhwa', ev, windup + seq + 320, { ground: lotusBed(windup), air: lotusFlames(windup), end: lotusFinale });
        ring(ev.x, ev.y, ev.r, 26, -ev.r * 2.2, SPIRIT, { add: true, soft: true, life: windup + 150, size: 7, up: 30, gravity: -30, z: 10, spin: 2 });
      },
      strike(ev) {
        kit.follow('yeonhwa', ev.x, ev.y);
        lotus.pulse = kit.now();
        kit.mark('ground', ev, 560, shockPaint(SPIRIT, 0.06));
        scatter(ev, 12, SPIRIT.slice(1), { add: true, soft: true, life: 1100, size: rand(5, 9), up: 50, gravity: -50, z: 4 });
        kit.burst(ev.x, ev.y, 6, 0.6, '#9dffb0', { add: true, life: 900, size: 2.6, up: 120, gravity: -30, z: 10 });
        if (first('yeonhwa', 600)) {
          kit.flash(ev, 1.4);
          kit.shake(3, 120);
        }
      },
    },
  };

  function frame(view: View, now: number): void {
    for (const [id, b] of bolts) {
      const age = now - b.seen;
      if (age < 45) continue;
      if (age > 240) {
        bolts.delete(id);
        continue;
      }
      drawLance(view, b, 1 - age / 240);
    }
  }

  function forget(live: Set<number>): void {
    for (const id of prevPos.keys()) if (!live.has(id)) prevPos.delete(id);
    for (const id of trails.keys()) if (!live.has(id)) trails.delete(id);
  }

  return { handlers, frame, forget };
}

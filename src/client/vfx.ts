import { WEAPONS } from '../data/saga.ts';
import { createArts } from './vfx-arts.ts';
import { GOLD, TAU, clamp01, crescent, ease, flat, glow, rand, rgbOf, seal, shockArcs, softRing, tileScale } from './vfx-draw.ts';
import type { At, BurstOpts, FxEvent, Kit, Layer, Look, Paint, Shape, Tone, View } from './vfx-draw.ts';

export type { View } from './vfx-draw.ts';

type Fx = { shape: Shape; x: number; y: number; r: number; dir: number; half: number; color: string; core: string; born: number; life: number; seed: number; add: boolean };
type Mark = Look & { layer: Layer; paint: Paint };
type Field = Look & { look: string; tx: number; ty: number; ended: boolean; ground?: Paint; air?: Paint; end?: (me: Look) => void };
type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; gravity: number; born: number; life: number; size: number; color: string; add: boolean; soft: boolean; spin: number; cx: number; cy: number; streak: number };
type Shot = { id: number; team: number; x: number; y: number; k: string };

const PALETTE: Tone[] = [
  { color: '#e8c15a', core: '#fff6d8' },
  { color: '#6fcf7a', core: '#eaffea' },
  { color: '#6fb7ff', core: '#eaf5ff' },
  { color: '#ff5a4a', core: '#ffd9d2' },
];
const MAX_FX = 90;
const MAX_MARKS = 180;
const MAX_PARTICLES = 720;

const golden = (look: string) => !!WEAPONS[look]?.evolved;

export function createVfx() {
  const fxs: Fx[] = [];
  const marks: Mark[] = [];
  const fields: Field[] = [];
  const particles: Particle[] = [];
  const lastScreen = new Map<number, { x: number; y: number; angle: number }>();
  let shakeUntil = 0;
  let shakePower = 0;
  let clock = 0;
  let partClock = 0;

  function advance(now: number): void {
    if (partClock === 0) partClock = now;
    clock = now;
  }

  function push(shape: Shape, at: At, tone: Tone, life: number, add = false): void {
    fxs.push({ shape, x: at.x, y: at.y, r: at.r, dir: at.dir ?? 0, half: at.half ?? Math.PI, color: tone.color, core: tone.core, born: clock, life, seed: Math.random() * 1000, add });
    if (fxs.length > MAX_FX) fxs.shift();
  }

  function look(at: At, life: number): Look {
    return { x: at.x, y: at.y, r: at.r, dir: at.dir ?? 0, half: at.half ?? Math.PI, seed: Math.random() * 1000, born: clock, life, t: 0, age: 0 };
  }

  function burst(x: number, y: number, count: number, speed: number, color: string, opts: BurstOpts = {}): void {
    for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * TAU;
      const v = rand(speed * 0.3, speed);
      const vx = opts.vx === undefined ? Math.cos(a) * v : opts.vx * rand(0.7, 1.3);
      const vy = opts.vy === undefined ? Math.sin(a) * v : opts.vy * rand(0.7, 1.3);
      particles.push({ x, y, z: opts.z ?? 14, vx, vy, vz: rand(0.4, 1) * (opts.up ?? 90), gravity: opts.gravity ?? 260, born: clock, life: rand(0.6, 1) * (opts.life ?? 450), size: rand(0.6, 1) * (opts.size ?? 3), color, add: opts.add ?? false, soft: opts.soft ?? false, spin: opts.spin ?? 0, cx: opts.cx ?? x, cy: opts.cy ?? y, streak: opts.streak ?? 0 });
    }
  }

  function shake(power: number, ms: number): void {
    if (power < shakePower && clock < shakeUntil) return;
    shakePower = power;
    shakeUntil = clock + ms;
  }

  const flashPaint: Paint = (view, me) => {
    const ctx = view.ctx;
    const x = view.sx(me.x, me.y);
    const y = view.sy(me.x, me.y) - 24;
    const R = me.r * tileScale(view);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, R * (0.8 + me.t * 0.5), '255,250,230', 0.9 * (1 - me.t));
    glow(ctx, x, y, R * 0.3, '255,255,255', 1 - me.t);
    ctx.globalCompositeOperation = 'source-over';
  };

  const kit: Kit = {
    now: () => clock,
    shape: (shape, at, tone, life, add) => push(shape, at, tone, life, add),
    mark: (layer, at, life, paint) => {
      marks.push({ ...look(at, life), layer, paint });
      if (marks.length > MAX_MARKS) marks.shift();
    },
    field: (name, at, life, paints) => fields.push({ ...look(at, life), look: name, tx: at.x, ty: at.y, ended: false, ...paints }),
    follow: (name, x, y) => {
      let best: Field | undefined;
      let bestD = 4;
      for (const f of fields) {
        const d = Math.hypot(f.tx - x, f.ty - y);
        if (f.look === name && !f.ended && d < bestD) {
          best = f;
          bestD = d;
        }
      }
      if (best) {
        best.tx = x;
        best.ty = y;
      }
    },
    burst,
    shake,
    flash: (at, r) => kit.mark('air', { ...at, r }, 90, flashPaint),
  };
  const arts = createArts(kit);

  function genericCast(ev: FxEvent): void {
    push('pillar', ev, GOLD, 700);
    push('shock', ev, GOLD, 520);
    shake(4, 160);
  }

  function onFx(ev: FxEvent, now: number): void {
    advance(now);
    const name = ev.w ?? '';
    const art = arts.handlers[name];
    if (ev.k === 'cast') return art?.cast ? art.cast(ev) : genericCast(ev);
    if (art?.strike && ev.k !== 'dash') return art.strike(ev);
    const tone = golden(name) ? GOLD : PALETTE[ev.c] ?? PALETTE[0];
    if (ev.k === 'arc') {
      const full = (ev.half ?? 0) >= Math.PI - 0.01;
      push(full ? 'whirl' : 'slash', ev, tone, full ? 420 : 210);
      if (golden(name)) push(full ? 'shock' : 'slash', { ...ev, r: ev.r * (full ? 1 : 0.7) }, tone, full ? 420 : 300);
      const dir = ev.dir ?? 0;
      for (let i = 0; i < (full ? 8 : 4); i++) {
        const a = full ? Math.random() * TAU : dir + rand(-1, 1) * (ev.half ?? 1);
        burst(ev.x + Math.cos(a) * ev.r * 0.8, ev.y + Math.sin(a) * ev.r * 0.8, 1, 2.5, tone.core, { life: 260, size: 2.4, up: 50 });
      }
    } else if (ev.k === 'boom') {
      push('boom', ev, tone, 420);
      burst(ev.x, ev.y, Math.min(26, Math.round(8 + ev.r * 6)), 2.2 + ev.r * 1.6, name.startsWith('pokbu') ? '#ffb347' : tone.color, { up: 190, life: 620, size: 3.6 });
      if (name.startsWith('pokbu')) {
        burst(ev.x, ev.y, 8, 1.5, '#5a4a40', { up: 60, life: 900, size: 6, gravity: -30 });
        shake(4, 180);
      }
    } else if (ev.k === 'dash') {
      push('streak', ev, tone, name === 'charge' ? 520 : 320);
      const dir = ev.dir ?? 0;
      for (let d = 0; d < ev.r; d += 0.45) burst(ev.x + Math.cos(dir) * d, ev.y + Math.sin(dir) * d, name === 'charge' ? 2 : 1, 1.2, name === 'charge' ? '#b8a48a' : tone.core, { up: 40, life: 380, size: 3 });
      if (name === 'charge') shake(6, 220);
    } else if (name === 'slam') {
      push('shock', ev, tone, 480);
      push('crack', ev, tone, 900);
      burst(ev.x, ev.y, 18, ev.r * 2.2, '#b8a48a', { up: 150, life: 600, size: 4 });
      shake(9, 260);
    } else if (name === 'summon') {
      push('gate', ev, tone, 700);
      burst(ev.x, ev.y, 14, 2.4, '#9b6bd6', { up: 120, life: 700, size: 3.4, gravity: 40 });
    } else if (name === 'levelup' || name === 'evolve' || name === 'revive') {
      const big = name !== 'levelup';
      const t = name === 'revive' ? { color: '#7dffa0', core: '#f0fff4' } : big ? GOLD : { color: '#7fe9ff', core: '#f0fdff' };
      push('pillar', ev, t, big ? 1100 : 700);
      push('shock', { ...ev, r: big ? 4.5 : 2.2 }, t, big ? 700 : 450);
      burst(ev.x, ev.y, big ? 40 : 16, big ? 3.5 : 1.8, t.color, { up: 240, life: big ? 1100 : 700, size: 3.2, gravity: 90 });
      if (big) shake(5, 200);
    } else if (name.startsWith('jeonghwa')) {
      push('rune', ev, tone, 520);
      if (Math.random() < 0.6) burst(ev.x + rand(-1, 1) * ev.r * 0.6, ev.y + rand(-1, 1) * ev.r * 0.6, 2, 0.3, tone.core, { up: 110, life: 700, size: 2.4, gravity: -20, z: 2 });
    } else {
      push('shock', ev, tone, 340);
    }
  }

  function onHit(x: number, y: number, crit: boolean, onPlayer: boolean, now: number): void {
    advance(now);
    if (particles.length > MAX_PARTICLES - 40) return;
    const color = onPlayer ? '#ff7a6a' : crit ? '#ffe27a' : '#fff4dc';
    const n = crit ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = rand(4, crit ? 9 : 6.5);
      burst(x, y, 1, 0, color, { z: rand(16, 30), up: rand(20, 90), life: crit ? 220 : 160, size: crit ? 2.6 : 2, add: true, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 120, streak: crit ? 0.05 : 0.035 });
    }
    burst(x, y, 1, 0, onPlayer ? '#ff6b5a' : crit ? '#ffe9a0' : '#ffffff', { z: 24, up: 0, life: crit ? 200 : 120, size: crit ? 20 : 12, add: true, soft: true, gravity: 0 });
    if (onPlayer) shake(3, 120);
  }

  function onDeath(x: number, y: number, now: number): void {
    advance(now);
    burst(x, y, 6, 0.9, '#c8b0ff', { z: 20, up: 120, life: 800, size: rand(6, 10), gravity: -80, add: true, soft: true });
    burst(x, y, 6, 1.6, '#e6dcff', { z: 18, up: 60, life: 360, size: 2.2, add: true, streak: 0.03, gravity: 0 });
    burst(x, y, 3, 1.2, '#2e2440', { z: 12, up: 50, life: 520, size: 12, soft: true, gravity: -20 });
  }

  function paintAll(view: View, layer: Layer): void {
    const ctx = view.ctx;
    for (const f of fields) {
      const paint = layer === 'ground' ? f.ground : f.air;
      if (!paint || f.t >= 1) continue;
      paint(view, f, clock);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      m.age = clock - m.born;
      m.t = m.age / m.life;
      if (m.t >= 1) {
        marks.splice(i, 1);
        continue;
      }
      if (m.layer !== layer || m.t < 0) continue;
      m.paint(view, m, clock);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function stepFields(): void {
    for (let i = fields.length - 1; i >= 0; i--) {
      const f = fields[i];
      f.x += (f.tx - f.x) * 0.25;
      f.y += (f.ty - f.y) * 0.25;
      f.age = clock - f.born;
      f.t = f.age / f.life;
      if (!f.ended && f.t >= 1) {
        f.ended = true;
        f.end?.(f);
      }
      if (f.t >= 1) fields.splice(i, 1);
    }
  }

  function drawGround(view: View, now: number): void {
    advance(now);
    const ctx = view.ctx;
    stepFields();
    for (let i = fxs.length - 1; i >= 0; i--) {
      const fx = fxs[i];
      const t = (clock - fx.born) / fx.life;
      if (t >= 1) {
        fxs.splice(i, 1);
        continue;
      }
      if (t < 0) continue;
      const fade = 1 - t;
      ctx.globalCompositeOperation = fx.add ? 'lighter' : 'source-over';
      if (fx.shape === 'slash') {
        const { k, turn } = flat(view, fx.x, fx.y);
        const R = fx.r * k;
        const d = fx.dir + turn;
        const sweep = ease.outExpo(t * 2);
        const from = d - fx.half;
        const head = from + fx.half * 2 * sweep;
        const tail = from + fx.half * 2 * clamp01(sweep - 0.7 + t * 0.5);
        ctx.globalCompositeOperation = 'lighter';
        crescent(ctx, R, tail, head, R * 0.3 * (1 - 0.4 * t), [[1, fx.color, 0.5 * fade], [0.45, fx.core, 0.9 * fade], [0.15, '#ffffff', fade]]);
        ctx.restore();
      } else if (fx.shape === 'whirl') {
        const R = fx.r * flat(view, fx.x, fx.y).k;
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < 3; b++) {
          const a0 = fx.dir + fx.seed + ease.outQuart(t) * TAU * 0.9 + (b * TAU) / 3;
          crescent(ctx, R, a0, a0 + 1.5, R * 0.24 * (1 - 0.5 * t), [[1, fx.color, 0.45 * fade], [0.42, fx.core, 0.85 * fade], [0.14, '#ffffff', fade]]);
        }
        ctx.restore();
      } else if (fx.shape === 'rune') {
        const R = fx.r * flat(view, fx.x, fx.y).k;
        seal(ctx, R, clock, fx.seed, [fx.color, fx.color, fx.core, '#ffffff'], ease.outQuart(t * 3), Math.min(1, fade * 2.5), 'trigram', 0.6);
        ctx.restore();
      } else if (fx.shape === 'shock' || fx.shape === 'gate') {
        const R = fx.r * flat(view, fx.x, fx.y).k * (0.25 + 0.75 * ease.outQuart(t * 1.3));
        ctx.globalCompositeOperation = 'lighter';
        softRing(ctx, R, R * 0.18, rgbOf(fx.shape === 'gate' ? '#9b6bd6' : fx.color), 0.55 * fade);
        shockArcs(ctx, R, t, fx.seed, [[1, fx.color, 0.55 * fade], [0.45, fx.core, 0.95 * fade]], 7, 0.08);
        ctx.restore();
      } else if (fx.shape === 'boom') {
        const R = fx.r * flat(view, fx.x, fx.y).k;
        const grow = ease.outQuart(t * 1.5);
        ctx.globalCompositeOperation = 'lighter';
        if (t < 0.3) glow(ctx, 0, 0, R * (0.5 + t * 1.4), rgbOf(fx.core), (0.3 - t) / 0.3);
        softRing(ctx, R * (0.35 + 0.65 * grow), R * 0.22, rgbOf(fx.color), 0.6 * fade);
        shockArcs(ctx, R * (0.35 + 0.65 * grow), t, fx.seed, [[1, fx.color, 0.6 * fade], [0.45, fx.core, fade]], 8, 0.1);
        ctx.restore();
      } else if (fx.shape === 'crack') {
        view.path(fx.x, fx.y, () => {
          for (let k = 0; k < 7; k++) {
            const a = fx.seed + (k * TAU) / 7;
            ctx.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3);
            ctx.lineTo(Math.cos(a + 0.18) * fx.r * 0.55, Math.sin(a + 0.18) * fx.r * 0.55);
            ctx.lineTo(Math.cos(a - 0.08) * fx.r, Math.sin(a - 0.08) * fx.r);
          }
        });
        ctx.globalAlpha = fade * 0.8;
        ctx.strokeStyle = '#120c0c';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (fx.shape === 'scorch') {
        const R = fx.r * flat(view, fx.x, fx.y).k;
        const g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
        g.addColorStop(0, `rgba(18,8,4,${0.55 * fade})`);
        g.addColorStop(0.7, `rgba(40,14,6,${0.35 * fade})`);
        g.addColorStop(1, 'rgba(40,14,6,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, TAU);
        ctx.fill();
        if (t < 0.6) {
          ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 18; k++) {
            const a = fx.seed * 1.7 + k * 2.39;
            const d = R * Math.sqrt(((fx.seed * (k + 3)) % 1) * 0.9);
            const live = clamp01((0.6 - t) / 0.6) * (0.6 + 0.4 * Math.sin(clock / 120 + k * 1.3));
            glow(ctx, Math.cos(a) * d, Math.sin(a) * d, 3 + (k % 3) * 2, k % 2 ? '255,150,50' : '255,210,120', live);
          }
        }
        ctx.restore();
      } else if (fx.shape === 'streak') {
        const nx = -Math.sin(fx.dir);
        const ny = Math.cos(fx.dir);
        const ex = Math.cos(fx.dir) * fx.r;
        const ey = Math.sin(fx.dir) * fx.r;
        const start = Math.min(0.9, t * 1.2);
        view.path(fx.x, fx.y, () => {
          ctx.moveTo(ex * start, ey * start);
          ctx.lineTo(ex + nx * 0.42, ey + ny * 0.42);
          ctx.lineTo(ex - nx * 0.42, ey - ny * 0.42);
          ctx.closePath();
        });
        ctx.globalAlpha = fade * 0.55;
        ctx.fillStyle = fx.color;
        ctx.fill();
        view.path(fx.x, fx.y, () => {
          ctx.moveTo(ex * start, ey * start);
          ctx.lineTo(ex + nx * 0.14, ey + ny * 0.14);
          ctx.lineTo(ex - nx * 0.14, ey - ny * 0.14);
          ctx.closePath();
        });
        ctx.globalAlpha = fade;
        ctx.fillStyle = fx.core;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    paintAll(view, 'ground');
  }

  function drawAir(view: View, now: number, dtMs: number): void {
    advance(now);
    const ctx = view.ctx;
    paintAll(view, 'air');
    arts.frame(view, clock);
    for (const fx of fxs) {
      const t = (clock - fx.born) / fx.life;
      if (t >= 1 || t < 0) continue;
      const x = view.sx(fx.x, fx.y);
      const y = view.sy(fx.x, fx.y);
      if (fx.shape === 'pillar') {
        const w = 46 * (1 - t * 0.6);
        const h = 320;
        const grad = ctx.createLinearGradient(x, y - h, x, y);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.7, fx.color);
        grad.addColorStop(1, fx.core);
        ctx.globalAlpha = (1 - t) * 0.6;
        ctx.fillStyle = grad;
        ctx.fillRect(x - w / 2, y - h, w, h);
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.fillRect(x - w / 8, y - h, w / 4, h);
      }
      ctx.globalAlpha = 1;
    }

    const dt = Math.min(0.05, dtMs / 1000, (clock - partClock) / 1000);
    partClock = clock;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const t = (clock - p.born) / p.life;
      if (t >= 1) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      if (p.spin) {
        const a = p.spin * dt;
        const dx = p.x - p.cx;
        const dy = p.y - p.cy;
        p.x = p.cx + dx * Math.cos(a) - dy * Math.sin(a);
        p.y = p.cy + dx * Math.sin(a) + dy * Math.cos(a);
      }
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.3;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
      const x = view.sx(p.x, p.y);
      const y = view.sy(p.x, p.y) - p.z;
      const s = p.size * (1 - t * 0.5);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      if (p.streak) {
        const tx = view.sx(p.x - p.vx * p.streak, p.y - p.vy * p.streak);
        const ty = view.sy(p.x - p.vx * p.streak, p.y - p.vy * p.streak) - p.z + p.vz * p.streak;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();
        continue;
      }
      if (p.soft) {
        glow(ctx, x, y, s, rgbOf(p.color), (p.add ? 1 : Math.min(1, t * 4)) * (1 - t * t));
        continue;
      }
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = p.color;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawShot(view: View, shot: Shot, wx: number, wy: number, now: number): void {
    advance(now);
    const ctx = view.ctx;
    const x = view.sx(wx, wy);
    const gy = view.sy(wx, wy);
    const y = gy - 26;
    const prev = lastScreen.get(shot.id);
    const moved = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
    const angle = prev && moved > 0.5 ? Math.atan2(y - prev.y, x - prev.x) : prev?.angle ?? 0;
    lastScreen.set(shot.id, { x, y, angle });
    const k = shot.k;

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, gy, 6, 3, 0, 0, TAU);
    ctx.fill();

    const art = arts.handlers[k];
    if (art?.shot) {
      art.shot(view, { id: shot.id, x, y, gy, wx, wy, angle, fresh: !prev }, clock);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    const evolved = golden(k);
    if (k.startsWith('yuseong') || k.startsWith('sansi') || k.startsWith('gwantong')) {
      const beam = k.startsWith('gwantong');
      const len = beam ? 78 : 26;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      const trail = ctx.createLinearGradient(-len * 1.9, 0, 0, 0);
      const rgb = evolved ? '255,216,74' : beam ? '150,240,255' : '200,255,210';
      trail.addColorStop(0, `rgba(${rgb},0)`);
      trail.addColorStop(1, `rgba(${rgb},${beam ? 0.85 : 0.55})`);
      ctx.strokeStyle = trail;
      ctx.lineWidth = beam ? 7 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len * 1.9, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.strokeStyle = beam ? '#ffffff' : '#d8c8a0';
      ctx.lineWidth = beam ? 2.5 : 2;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.fillStyle = evolved ? '#ffd84a' : beam ? '#e8fbff' : '#e8e8f0';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(1, -5);
      ctx.lineTo(1, 5);
      ctx.closePath();
      ctx.fill();
      if (!beam) {
        ctx.strokeStyle = evolved ? '#ffd84a' : '#6fcf7a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(-len - 6, -4);
        ctx.moveTo(-len, 0);
        ctx.lineTo(-len - 6, 4);
        ctx.stroke();
      }
      ctx.restore();
      if (beam) glow(ctx, x, y, 16, rgb, 0.7);
    } else if (k.startsWith('pokbu')) {
      glow(ctx, x, y, evolved ? 22 : 16, evolved ? '255,216,74' : '255,170,80', 0.6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(clock / 90 + shot.id);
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
      if (Math.random() < 0.4) burst(wx, wy, 1, 0.4, '#ffb347', { z: 26, up: 30, life: 300, size: 2.4 });
    } else if (k.startsWith('gwebong')) {
      const flick = 1 + Math.sin(clock / 60 + shot.id) * 0.15;
      glow(ctx, x, y, 20 * flick, '140,255,220', 0.55);
      ctx.fillStyle = '#d8fff2';
      ctx.beginPath();
      ctx.moveTo(x, y - 13 * flick);
      ctx.quadraticCurveTo(x + 8, y - 2, x, y + 7);
      ctx.quadraticCurveTo(x - 8, y - 2, x, y - 13 * flick);
      ctx.fill();
      ctx.fillStyle = '#5ee6c0';
      ctx.beginPath();
      ctx.arc(x, y + 1, 3.5, 0, TAU);
      ctx.fill();
      if (Math.random() < 0.35) burst(wx, wy, 1, 0.3, '#8cffdc', { z: 30, up: 60, life: 420, size: 2.2, gravity: -40 });
    } else if (k === 'foe') {
      glow(ctx, x, y, 15, '255,70,50', 0.9);
      ctx.fillStyle = '#2a0808';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff8a70';
      ctx.beginPath();
      ctx.arc(x - 1.5, y - 1.5, 2, 0, TAU);
      ctx.fill();
      if (Math.random() < 0.3) burst(wx, wy, 1, 0.3, '#a02818', { z: 26, up: 10, life: 320, size: 2.6, gravity: 0 });
    } else {
      const pulse = 1 + Math.sin(clock / 70 + shot.id) * 0.12;
      const rgb = evolved ? '255,216,74' : shot.team === 0 ? '120,190,255' : '255,110,90';
      glow(ctx, x, y, (evolved ? 20 : 15) * pulse, rgb, 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, (evolved ? 5 : 3.5) * pulse, 0, TAU);
      ctx.fill();
      if (Math.random() < 0.5) burst(wx, wy, 1, 0.5, evolved ? '#ffd84a' : '#8fc8ff', { z: 26, up: 20, life: 340, size: 2.4, gravity: 30 });
    }
  }

  function offset(now: number): { x: number; y: number } {
    if (now >= shakeUntil) return { x: 0, y: 0 };
    const k = shakePower * ((shakeUntil - now) / 260);
    return { x: Math.round((Math.random() - 0.5) * 2 * k), y: Math.round((Math.random() - 0.5) * 2 * k) };
  }

  function forget(liveIds: Set<number>): void {
    arts.forget(liveIds);
    if (lastScreen.size < 400) return;
    for (const id of lastScreen.keys()) if (!liveIds.has(id)) lastScreen.delete(id);
  }

  return { onFx, onHit, onDeath, drawGround, drawAir, drawShot, offset, forget };
}

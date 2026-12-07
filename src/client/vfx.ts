import type { GameEvent } from '../sim/types.ts';

export type View = {
  ctx: CanvasRenderingContext2D;
  sx: (x: number, y: number) => number;
  sy: (x: number, y: number) => number;
  path: (wx: number, wy: number, build: () => void) => void;
};

type FxEvent = Extract<GameEvent, { e: 'fx' }>;
type Shape = 'slash' | 'whirl' | 'rune' | 'shock' | 'boom' | 'crack' | 'streak' | 'pillar' | 'bolt' | 'gate';
type Fx = { shape: Shape; x: number; y: number; r: number; dir: number; half: number; color: string; core: string; born: number; life: number; seed: number };
type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; gravity: number; born: number; life: number; size: number; color: string };
type Shot = { id: number; team: number; x: number; y: number; k: string };

const PALETTE = [
  { color: '#e8c15a', core: '#fff6d8' },
  { color: '#6fcf7a', core: '#eaffea' },
  { color: '#6fb7ff', core: '#eaf5ff' },
  { color: '#ff5a4a', core: '#ffd9d2' },
];
const GOLD = { color: '#ffd84a', core: '#fffbe6' };
const EVOLVED = new Set(['dan2', 'hoe2', 'yuseong2', 'sansi2', 'gwantong2', 'yeongtan2', 'pokbu2', 'jeonghwa2', 'gwebong2']);
const MAX_FX = 90;
const MAX_PARTICLES = 520;
const TAU = Math.PI * 2;

export function createVfx() {
  const fxs: Fx[] = [];
  const particles: Particle[] = [];
  const lastScreen = new Map<number, { x: number; y: number; angle: number }>();
  let shakeUntil = 0;
  let shakePower = 0;

  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  function push(shape: Shape, ev: { x: number; y: number; r: number; dir?: number; half?: number }, tone: { color: string; core: string }, now: number, life: number): void {
    fxs.push({ shape, x: ev.x, y: ev.y, r: ev.r, dir: ev.dir ?? 0, half: ev.half ?? Math.PI, color: tone.color, core: tone.core, born: now, life, seed: Math.random() * 1000 });
    if (fxs.length > MAX_FX) fxs.shift();
  }

  function burst(x: number, y: number, count: number, speed: number, color: string, now: number, opts: { z?: number; up?: number; life?: number; size?: number; gravity?: number } = {}): void {
    for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * TAU;
      const v = rand(speed * 0.3, speed);
      particles.push({ x, y, z: opts.z ?? 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(0.4, 1) * (opts.up ?? 90), gravity: opts.gravity ?? 260, born: now, life: rand(0.6, 1) * (opts.life ?? 450), size: rand(0.6, 1) * (opts.size ?? 3), color });
    }
  }

  function shake(now: number, power: number, ms: number): void {
    if (power < shakePower && now < shakeUntil) return;
    shakePower = power;
    shakeUntil = now + ms;
  }

  function onFx(ev: FxEvent, now: number): void {
    const look = ev.w ?? '';
    const tone = EVOLVED.has(look) ? GOLD : PALETTE[ev.c] ?? PALETTE[0];
    if (ev.k === 'arc') {
      const full = (ev.half ?? 0) >= Math.PI - 0.01;
      push(full ? 'whirl' : 'slash', ev, tone, now, full ? 420 : 210);
      if (EVOLVED.has(look)) push(full ? 'shock' : 'slash', { ...ev, r: ev.r * (full ? 1 : 0.7) }, tone, now, full ? 420 : 300);
      const dir = ev.dir ?? 0;
      for (let i = 0; i < (full ? 8 : 4); i++) {
        const a = full ? Math.random() * TAU : dir + rand(-1, 1) * (ev.half ?? 1);
        burst(ev.x + Math.cos(a) * ev.r * 0.8, ev.y + Math.sin(a) * ev.r * 0.8, 1, 2.5, tone.core, now, { life: 260, size: 2.4, up: 50 });
      }
    } else if (ev.k === 'boom') {
      push('boom', ev, tone, now, 420);
      burst(ev.x, ev.y, Math.min(26, Math.round(8 + ev.r * 6)), 2.2 + ev.r * 1.6, look.startsWith('pokbu') ? '#ffb347' : tone.color, now, { up: 190, life: 620, size: 3.6 });
      if (look.startsWith('pokbu')) {
        burst(ev.x, ev.y, 8, 1.5, '#5a4a40', now, { up: 60, life: 900, size: 6, gravity: -30 });
        shake(now, look === 'pokbu2' ? 7 : 4, 180);
      }
      if (look === 'pokbu2') push('bolt', ev, GOLD, now, 220);
    } else if (ev.k === 'dash') {
      push('streak', ev, tone, now, look === 'charge' ? 520 : 320);
      const dir = ev.dir ?? 0;
      for (let d = 0; d < ev.r; d += 0.45) burst(ev.x + Math.cos(dir) * d, ev.y + Math.sin(dir) * d, look === 'charge' ? 2 : 1, 1.2, look === 'charge' ? '#b8a48a' : tone.core, now, { up: 40, life: 380, size: 3 });
      if (look === 'charge') shake(now, 6, 220);
    } else if (look === 'slam') {
      push('shock', ev, tone, now, 480);
      push('crack', ev, tone, now, 900);
      burst(ev.x, ev.y, 18, ev.r * 2.2, '#b8a48a', now, { up: 150, life: 600, size: 4 });
      shake(now, 9, 260);
    } else if (look === 'summon') {
      push('gate', ev, tone, now, 700);
      burst(ev.x, ev.y, 14, 2.4, '#9b6bd6', now, { up: 120, life: 700, size: 3.4, gravity: 40 });
    } else if (look === 'levelup' || look === 'evolve' || look === 'revive') {
      const big = look !== 'levelup';
      const t = look === 'revive' ? { color: '#7dffa0', core: '#f0fff4' } : big ? GOLD : { color: '#7fe9ff', core: '#f0fdff' };
      push('pillar', ev, t, now, big ? 1100 : 700);
      push('shock', { ...ev, r: big ? 4.5 : 2.2 }, t, now, big ? 700 : 450);
      burst(ev.x, ev.y, big ? 40 : 16, big ? 3.5 : 1.8, t.color, now, { up: 240, life: big ? 1100 : 700, size: 3.2, gravity: 90 });
      if (big) shake(now, 5, 200);
    } else if (look.startsWith('jeonghwa')) {
      push('rune', ev, tone, now, 520);
      if (Math.random() < 0.6) burst(ev.x + rand(-1, 1) * ev.r * 0.6, ev.y + rand(-1, 1) * ev.r * 0.6, 2, 0.3, tone.core, now, { up: 110, life: 700, size: 2.4, gravity: -20, z: 2 });
    } else {
      push('shock', ev, tone, now, 340);
    }
  }

  function onHit(x: number, y: number, crit: boolean, onPlayer: boolean, now: number): void {
    if (particles.length > MAX_PARTICLES - 40) return;
    burst(x, y, crit ? 6 : 3, crit ? 3.2 : 2, onPlayer ? '#ff6b6b' : crit ? '#ffd84a' : '#ffffff', now, { z: 26, up: 70, life: crit ? 380 : 240, size: crit ? 3.2 : 2.2 });
    if (onPlayer) shake(now, 3, 120);
  }

  function onDeath(x: number, y: number, now: number): void {
    burst(x, y, 7, 1.4, '#b9a4e8', now, { z: 20, up: 150, life: 650, size: 3.4, gravity: -60 });
    burst(x, y, 4, 2.2, '#3a2f4a', now, { z: 10, up: 60, life: 420, size: 5 });
  }

  function crescent(view: View, fx: Fx, inner: number, a0: number, a1: number): void {
    view.path(fx.x, fx.y, () => {
      view.ctx.arc(0, 0, fx.r, a0, a1);
      view.ctx.arc(0, 0, fx.r * inner, a1, a0, true);
      view.ctx.closePath();
    });
  }

  function drawGround(view: View, now: number): void {
    const ctx = view.ctx;
    for (let i = fxs.length - 1; i >= 0; i--) {
      const fx = fxs[i];
      const t = (now - fx.born) / fx.life;
      if (t >= 1) {
        fxs.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      if (fx.shape === 'slash') {
        const sweep = Math.min(1, t * 2.2);
        const a0 = fx.dir - fx.half;
        const a1 = a0 + fx.half * 2 * sweep;
        const tail = a0 + fx.half * 2 * Math.max(0, sweep - 0.75 + t * 0.4);
        crescent(view, fx, 0.45 + 0.3 * t, tail, a1);
        ctx.globalAlpha = fade * 0.55;
        ctx.fillStyle = fx.color;
        ctx.fill();
        crescent(view, fx, 0.86, Math.max(tail, a1 - 0.9), a1);
        ctx.globalAlpha = fade;
        ctx.fillStyle = fx.core;
        ctx.fill();
      } else if (fx.shape === 'whirl') {
        for (let b = 0; b < 3; b++) {
          const a0 = fx.dir + fx.seed + t * TAU * 1.4 + (b * TAU) / 3;
          crescent(view, fx, 0.55 + 0.25 * t, a0, a0 + 1.5);
          ctx.globalAlpha = fade * 0.5;
          ctx.fillStyle = fx.color;
          ctx.fill();
          crescent(view, fx, 0.9, a0 + 0.9, a0 + 1.5);
          ctx.globalAlpha = fade;
          ctx.fillStyle = fx.core;
          ctx.fill();
        }
      } else if (fx.shape === 'rune') {
        const spin = now / 1400 + fx.seed;
        view.path(fx.x, fx.y, () => ctx.arc(0, 0, fx.r, 0, TAU));
        ctx.globalAlpha = fade * 0.14;
        ctx.fillStyle = fx.color;
        ctx.fill();
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = fx.core;
        ctx.lineWidth = 2;
        ctx.stroke();
        view.path(fx.x, fx.y, () => ctx.arc(0, 0, fx.r * 0.72, 0, TAU));
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        view.path(fx.x, fx.y, () => {
          for (let k = 0; k < 2; k++) {
            for (let p = 0; p <= 3; p++) {
              const a = spin + k * (Math.PI / 3) + (p * TAU) / 3;
              const px = Math.cos(a) * fx.r * 0.72;
              const py = Math.sin(a) * fx.r * 0.72;
              if (p === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
          }
        });
        ctx.globalAlpha = fade * 0.6;
        ctx.stroke();
      } else if (fx.shape === 'shock' || fx.shape === 'gate') {
        const grow = 0.25 + 0.75 * (1 - (1 - t) * (1 - t));
        view.path(fx.x, fx.y, () => ctx.arc(0, 0, fx.r * grow, 0, TAU));
        ctx.globalAlpha = fade * 0.16;
        ctx.fillStyle = fx.shape === 'gate' ? '#3a1f5a' : fx.color;
        ctx.fill();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2 + 5 * fade;
        ctx.stroke();
      } else if (fx.shape === 'boom') {
        if (t < 0.35) {
          view.path(fx.x, fx.y, () => ctx.arc(0, 0, fx.r * (0.4 + t * 1.7), 0, TAU));
          ctx.globalAlpha = (0.35 - t) / 0.35;
          ctx.fillStyle = fx.core;
          ctx.fill();
        }
        view.path(fx.x, fx.y, () => ctx.arc(0, 0, fx.r * (0.3 + 0.7 * Math.sqrt(t)), 0, TAU));
        ctx.globalAlpha = fade * 0.3;
        ctx.fillStyle = fx.color;
        ctx.fill();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = fx.core;
        ctx.lineWidth = 1.5 + 4 * fade;
        ctx.stroke();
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
    }
  }

  function drawAir(view: View, now: number, dtMs: number): void {
    const ctx = view.ctx;
    for (const fx of fxs) {
      const t = (now - fx.born) / fx.life;
      if (t >= 1) continue;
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
      } else if (fx.shape === 'bolt') {
        ctx.globalAlpha = 1 - t;
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass === 0 ? fx.color : '#ffffff';
          ctx.lineWidth = pass === 0 ? 7 : 2.5;
          ctx.beginPath();
          ctx.moveTo(x + Math.sin(fx.seed) * 60, y - 460);
          for (let k = 1; k <= 7; k++) ctx.lineTo(x + Math.sin(fx.seed * (k + 1) * 1.7) * 26 * (1 - k / 7), y - 460 + (460 * k) / 7);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    const dt = Math.min(0.05, dtMs / 1000);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const t = (now - p.born) / p.life;
      if (t >= 1) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.3;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
      const x = view.sx(p.x, p.y);
      const y = view.sy(p.x, p.y) - p.z;
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = p.color;
      const s = p.size * (1 - t * 0.5);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha = 1): void {
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function drawShot(view: View, shot: Shot, wx: number, wy: number, now: number): void {
    const ctx = view.ctx;
    const x = view.sx(wx, wy);
    const gy = view.sy(wx, wy);
    const y = gy - 26;
    const prev = lastScreen.get(shot.id);
    const moved = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
    const angle = prev && moved > 0.5 ? Math.atan2(y - prev.y, x - prev.x) : prev?.angle ?? 0;
    lastScreen.set(shot.id, { x, y, angle });
    const k = shot.k;
    const evolved = EVOLVED.has(k);

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, gy, 6, 3, 0, 0, TAU);
    ctx.fill();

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
      ctx.rotate(now / 90 + shot.id);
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
      if (Math.random() < 0.4) burst(wx, wy, 1, 0.4, '#ffb347', now, { z: 26, up: 30, life: 300, size: 2.4 });
    } else if (k.startsWith('gwebong')) {
      const flick = 1 + Math.sin(now / 60 + shot.id) * 0.15;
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
      if (Math.random() < 0.35) burst(wx, wy, 1, 0.3, '#8cffdc', now, { z: 30, up: 60, life: 420, size: 2.2, gravity: -40 });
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
      if (Math.random() < 0.3) burst(wx, wy, 1, 0.3, '#a02818', now, { z: 26, up: 10, life: 320, size: 2.6, gravity: 0 });
    } else {
      const pulse = 1 + Math.sin(now / 70 + shot.id) * 0.12;
      const rgb = evolved ? '255,216,74' : shot.team === 0 ? '120,190,255' : '255,110,90';
      glow(ctx, x, y, (evolved ? 20 : 15) * pulse, rgb, 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, (evolved ? 5 : 3.5) * pulse, 0, TAU);
      ctx.fill();
      if (Math.random() < 0.5) burst(wx, wy, 1, 0.5, evolved ? '#ffd84a' : '#8fc8ff', now, { z: 26, up: 20, life: 340, size: 2.4, gravity: 30 });
    }
  }

  function offset(now: number): { x: number; y: number } {
    if (now >= shakeUntil) return { x: 0, y: 0 };
    const k = shakePower * ((shakeUntil - now) / 260);
    return { x: Math.round((Math.random() - 0.5) * 2 * k), y: Math.round((Math.random() - 0.5) * 2 * k) };
  }

  function forget(liveIds: Set<number>): void {
    if (lastScreen.size < 400) return;
    for (const id of lastScreen.keys()) if (!liveIds.has(id)) lastScreen.delete(id);
  }

  return { onFx, onHit, onDeath, drawGround, drawAir, drawShot, offset, forget };
}

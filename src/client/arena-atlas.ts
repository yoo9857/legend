import * as vein10 from './arena-atlases/vein10.ts';
import * as barrier9 from './arena-atlases/barrier9.ts';
import * as gate8 from './arena-atlases/gate8.ts';
import * as hamlet6 from './arena-atlases/hamlet6.ts';
import * as stone5 from './arena-atlases/stone5.ts';
import * as valley4 from './arena-atlases/valley4.ts';
import * as snow3 from './arena-atlases/snow3.ts';
import * as gorge2 from './arena-atlases/gorge2.ts';
import * as frontier1 from './arena-atlases/frontier1.ts';
import * as cave7 from './arena-atlases/cave7.ts';

export type Round2Art = { flat?: string[]; flatStride?: number; bakedShadows?: boolean;
    shadow?: [number, number, number]; ambient?: string; air?: string; airTint?: string; pulse?: [string, number, number]; lightKeys?: string[]; overhang?: string[]; bluffCanopy?: [number,number,number,number]; wallFeature?: ["x" | "y", number][]; snowFlakes?: number; embeddedLights?: [string, number, number][];
  spindrift?: boolean; splitWall?: number; lightTints?: Record<string,string>; smoke?: [string,number,number,number][]; wisps?: [number,number,number,number]; mistBand?: [number,number,number] };
export type ArenaAtlas = typeof cave7 & { ARENA_BACKGROUND?: string; ARENA_AIR?: string; ARENA_ROUND2?: Round2Art; ARENA_GLOW?: typeof cave7.ARENA_GROUND };

export const ARENA_ATLASES: Record<string, ArenaAtlas> = { vein10, barrier9, gate8, hamlet6, stone5, valley4, snow3, gorge2, cave7, frontier1 };

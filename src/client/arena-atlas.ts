import * as frontier1 from './arena-atlases/frontier1.ts';
import * as cave7 from './arena-atlases/cave7.ts';

export type ArenaAtlas = typeof cave7 & { ARENA_BACKGROUND?: string; ARENA_AIR?: string };

export const ARENA_ATLASES: Record<string, ArenaAtlas> = { cave7, frontier1 };

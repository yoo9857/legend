export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"west-jamb":[65.0,125.5,34.743,103.651,1],"east-shard":[69.0,111.5,37.263,82.915,1],"marker-knot":[65.0,83.5,32.487,63.458,1],"fallen-ward":[61.0,49.5,30.487,25.937,0],"split-gravel":[57.0,41.5,27.572,24.005,0],"east-scree":[48.5,42.0,24.106,22.116,0],"restraint-scraps":[79.0,50.0,44.241,31.965,0],"seal-platform":[69.5,52.0,34.536,27.801,0],"flat-blue-inlay":[50.0,41.5,26.059,22.528,0],"stone-buckles":[52.5,38.5,26.35,22.428,0],"cord-tail":[45.5,44.0,17.182,25.359,0],"magenta-chips":[47.0,37.0,17.506,18.095,0],"shale-fan":[49.5,45.0,23.103,23.024,0],"drowned-ledge":[177.5,167.5,95.789,101.015,1],"rift-fan":[174.0,186.0,87.142,128.992,1],"cracked-parapet":[202.5,241.0,112.524,178.989,1]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-2","3_-2","4_-2","5_-2","0_-1","1_-1","2_-1","3_-1","4_-1","5_-1","6_-1","7_-1","-2_0","-1_0","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","8_0","9_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","-2_3","-1_3","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","8_3","9_3","0_4","1_4","2_4","3_4","4_4","5_4","6_4","7_4","2_5","3_5","4_5","5_5"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["fallen-ward","split-gravel","east-scree","restraint-scraps","seal-platform","flat-blue-inlay","stone-buckles","cord-tail","magenta-chips","shale-fan"],"flatStride":13,"ambient":"12,10,32","air":"motes","airTint":"184,116,185","pulse":["209,61,156",1020,0.17],"lightKeys":["west-jamb","east-shard"],"splitWall":32,"lightTints":{"west-jamb":"108,139,224","east-shard":"227,67,176"}};

export const ARENA_BACKGROUND = "rgb(17,12,28)";

export const ARENA_AIR = "still";

export const ARENA_GLOW = {"chunk":512,"ox":2048,"oy":0,"chunks":["5_1","6_1","3_2","4_2","5_2","6_2","4_3","5_3"]};

export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"mineral-fault":[74.5,168.5,41.618,126.704,1],"ore-chamber":[76.0,157.5,42.113,126.621,1],"shattered-ore":[71.0,152.0,41.618,121.262,1],"split-bluestone":[73.5,151.5,41.618,116.0,1],"low-glint":[52.5,36.0,24.269,20.531,0],"vein-spall":[54.0,46.5,24.891,26.336,0],"broken-threshold":[61.5,49.0,27.967,28.607,0],"shallow-shelf":[63.0,46.0,32.738,23.955,0],"recessed-lamp":[67.0,70.5,33.398,49.502,1],"fused-crust":[44.0,39.5,27.627,21.106,0],"needle-bed":[44.0,35.5,22.394,13.849,0],"split-flakes":[39.5,45.5,19.586,22.095,0],"cold-scree":[53.0,42.0,22.574,22.965,0],"shard-fan":[43.0,32.0,20.507,12.891,0],"worn-cut":[57.0,41.0,29.681,21.312,0],"slate_mantle":[303.5,243.0,164.421,145.478,1],"shattered_rib":[229.5,211.0,123.668,115.55,1],"deep_overhang":[252.5,240.5,132.245,156.895,1],"fault-shingles":[64.0,55.0,34.9,30.756,0],"crystal-pocket":[60.0,54.0,30.769,29.756,0],"cleft-spall":[56.5,52.5,27.446,28.256,0],"chipped-witness":[61.5,55.0,32.179,30.756,0],"sifted-rubble":[60.5,54.0,31.308,29.756,0],"fracture-scree":[59.5,52.0,30.232,27.756,0],"small-geode":[64.5,54.0,35.382,29.756,0],"cold-calcite":[61.5,53.0,32.296,28.756,0]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-2","3_-2","4_-2","5_-2","0_-1","1_-1","2_-1","3_-1","4_-1","5_-1","6_-1","7_-1","-2_0","-1_0","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","8_0","9_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","-2_3","-1_3","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","8_3","9_3","0_4","1_4","2_4","3_4","4_4","5_4","6_4","7_4","2_5","3_5","4_5","5_5"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["low-glint","vein-spall","broken-threshold","shallow-shelf","fused-crust","needle-bed","split-flakes","cold-scree","shard-fan","worn-cut","fault-shingles","crystal-pocket","cleft-spall","chipped-witness","sifted-rubble","fracture-scree","small-geode","cold-calcite"],"flatStride":9,"ambient":"4,12,29","air":"motes","airTint":"92,188,252","pulse":["77,174,231",2500,0.16],"lightKeys":["mineral-fault","ore-chamber","shattered-ore","split-bluestone","recessed-lamp"],"embeddedLights":[["keyway-fitted",36.9,0.78]],"lightTints":{"keyway-fitted":"91,178,255"}};

export const ARENA_BACKGROUND = "rgb(5,9,17)";

export const ARENA_AIR = "still";

export const ARENA_GLOW = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_0","2_1","3_1","4_1","5_1","6_1","7_1","0_2","1_2","2_2","3_2","4_2","5_2","6_2","1_3","2_3","5_3","6_3"]};

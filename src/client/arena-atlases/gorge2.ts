export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"gorge_needles":[53.5,123.5,27.756,95.506,1],"dead_hawthorn":[60.5,124.5,29.321,104.153,1],"dry_larch":[60.0,102.5,27.784,84.434,1],"sandstone_toe":[61.5,66.5,30.056,42.499,1],"shale_chips":[53.0,32.0,25.503,16.034,0],"washed_bones":[71.0,48.5,42.319,30.141,0],"badland_grass":[54.5,42.5,27.126,25.583,0],"broken_marker":[62.0,83.5,29.354,62.45,1],"fallen_sill":[61.0,37.0,33.133,23.441,0],"torn_seal_stand":[61.5,64.0,30.072,44.73,1],"bleached_ribcage":[56.5,70.5,27.598,49.786,1],"landslide_wedge":[54.0,94.5,30.273,65.286,1],"silt_cobbles":[53.5,37.0,23.572,19.471,0],"cracked_mud_plates":[54.5,32.0,25.828,14.861,0],"ochre_gravel_fan":[53.5,37.5,28.82,16.564,0],"brittle_roots":[48.5,39.5,22.296,26.559,0],"fallen_rib":[59.0,42.0,27.108,21.943,0],"flood_wrack":[52.0,33.0,29.215,17.153,0],"talus_slivers":[48.5,39.5,21.511,21.193,0],"joint_scree":[62.0,44.5,29.434,22.939,0]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-1","3_-1","4_-1","5_-1","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","2_4","3_4","4_4","5_4"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["shale_chips","washed_bones","badland_grass","fallen_sill","silt_cobbles","cracked_mud_plates","ochre_gravel_fan","brittle_roots","fallen_rib","flood_wrack","talus_slivers"],"flatStride":9,"ambient":"72,63,57","air":"dust","airTint":"158,149,132"};

export const ARENA_BACKGROUND = "rgb(68,63,57)";

export const ARENA_AIR = "still";

export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"snow_pine":[77.5,154.0,35.674,128.642,1],"wind_pines":[74.0,132.0,36.278,108.213,1],"cornice_shoulder":[64.5,84.0,35.298,57.078,1],"marked_cairn":[62.0,70.0,33.287,51.789,1],"hanging_ice":[56.5,89.0,30.3,63.183,1],"spindrift":[89.5,49.0,40.727,24.14,0],"slate_thaw":[54.0,44.0,30.264,22.281,0],"needle_litter":[47.0,35.0,20.509,22.06,0],"exposed_scree":[57.0,35.0,26.547,19.469,0],"bare_timber":[60.5,84.5,29.967,58.175,1],"ice_shards":[42.5,40.0,20.432,19.897,0],"bitten_bark":[49.5,36.5,27.195,21.061,0],"pass_hoof":[47.0,37.0,19.638,16.122,0],"snow_crust":[67.0,41.0,32.749,22.218,0],"scoured_grit":[43.5,35.5,19.6,19.741,0],"brown_needles":[57.0,35.0,29.111,20.54,0],"cirque_peak":[212.0,221.0,110.473,163.676,1],"folded_arete":[197.0,214.5,91.253,157.581,1],"broken_snow_saddle":[207.0,229.0,109.931,162.055,1]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-1","3_-1","4_-1","5_-1","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","2_4","3_4","4_4","5_4"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["spindrift","slate_thaw","needle_litter","exposed_scree","ice_shards","bitten_bark","pass_hoof","snow_crust","scoured_grit","brown_needles"],"flatStride":10,"shadow":[-0.54,-0.61,1.14],"ambient":"83,95,112","air":"snow","airTint":"238,244,242","spindrift":true,"snowFlakes":83};

export const ARENA_BACKGROUND = "rgb(103,114,125)";

export const ARENA_AIR = "snow";

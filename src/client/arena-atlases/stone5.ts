export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"standing_stones_a":[48.5,112.5,22.054,82.48,1],"standing_stones_b":[40.5,101.5,20.449,70.623,1],"broken_stele":[53.5,80.5,26.749,59.498,1],"votive_rope":[65.5,67.0,34.072,48.81,1],"offering_altar":[67.5,62.5,33.512,39.464,1],"ritual_vessels":[39.0,41.5,20.159,23.559,0],"stone_shards":[51.5,37.5,24.806,19.825,0],"offering_step":[66.5,44.5,34.093,25.34,0],"tallow_group":[48.0,43.0,23.443,23.019,0],"plateau_scrub":[46.0,43.5,24.7,23.232,0],"inscribed_socket":[50.5,37.5,25.085,19.315,0],"fallen_talisman":[39.5,26.0,17.722,14.169,0],"votive_coil":[43.5,35.0,21.716,19.982,0],"worn_paving":[48.0,37.0,23.463,19.594,0],"ritual_seat_0":[66.5,45.5,33.231,24.11,0],"ritual_seat_1":[60.5,42.0,30.216,22.73,0],"ritual_seat_2":[58.5,42.0,29.126,22.516,0],"seal_folds":[50.0,34.5,25.728,18.736,0],"wax_plates":[57.0,41.0,28.423,21.977,0],"granite_spalls":[54.0,37.0,28.039,18.309,0],"faded_witness":[58.5,42.0,30.106,23.089,0],"bowl_wick":[55.5,44.0,26.566,23.515,0],"falling_granite":[447.0,292.0,246.395,125.966,1],"slate_spires":[433.5,321.5,165.754,158.455,1],"twilight_terrace":[415.5,301.5,175.641,157.165,1]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-2","3_-2","4_-2","5_-2","0_-1","1_-1","2_-1","3_-1","4_-1","5_-1","6_-1","7_-1","-2_0","-1_0","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","8_0","9_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","-2_3","-1_3","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","8_3","9_3","0_4","1_4","2_4","3_4","4_4","5_4","6_4","7_4","2_5","3_5","4_5","5_5"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["ritual_vessels","stone_shards","offering_step","tallow_group","plateau_scrub","fallen_talisman","votive_coil","worn_paving","seal_folds","wax_plates","granite_spalls","faded_witness","bowl_wick"],"flatStride":8,"shadow":[-0.92,0.4,2.08],"ambient":"68,72,83","air":"embers","airTint":"171,165,181","lightKeys":["tallow_group"]};

export const ARENA_BACKGROUND = "rgb(40,48,61)";

export const ARENA_AIR = "still";

export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {"katsura_sapling":[89.5,154.5,43.464,131.407,1],"alders":[93.0,168.5,45.389,140.952,1],"bank_boulder":[60.0,66.0,30.392,44.56,1],"windfall_root":[66.5,95.5,30.719,72.125,1],"fern_rosette":[53.5,41.5,27.763,27.978,0],"brook_pebbles":[42.5,44.5,21.361,23.402,0],"sedge":[54.0,46.0,21.476,27.373,0],"root_steps":[54.0,41.0,23.367,24.41,0],"spring_rim":[66.0,35.0,32.933,19.298,0],"lichen_veils":[59.0,41.0,23.606,21.047,0],"fallen_twigs":[55.0,31.5,32.205,20.414,0],"leaf_litter":[43.5,41.0,23.42,23.614,0],"frayed_rushes":[41.0,51.5,17.998,29.3,0],"bank_shingle":[58.0,37.0,29.459,18.709,0],"low_driftwood":[47.0,43.5,18.35,25.098,0],"spring_glint":[58.0,37.5,29.029,20.67,0],"fern_banks":[513.0,257.0,251.912,121.839,0],"canopy_shelves":[499.0,359.5,225.134,240.929,0],"woodland_ridges":[710.0,440.5,316.728,265.647,0],"moss_carpet":[73.5,49.0,32.231,26.81,0],"root_swale":[74.5,44.0,38.468,24.997,0],"spring_marker":[74.0,43.0,37.96,24.807,0]};

export const ARENA_GROUND = {"chunk":512,"ox":2048,"oy":0,"chunks":["2_-2","3_-2","4_-2","5_-2","0_-1","1_-1","2_-1","3_-1","4_-1","5_-1","6_-1","7_-1","-2_0","-1_0","0_0","1_0","2_0","3_0","4_0","5_0","6_0","7_0","8_0","9_0","-2_1","-1_1","0_1","1_1","2_1","3_1","4_1","5_1","6_1","7_1","8_1","9_1","-2_2","-1_2","0_2","1_2","2_2","3_2","4_2","5_2","6_2","7_2","8_2","9_2","-2_3","-1_3","0_3","1_3","2_3","3_3","4_3","5_3","6_3","7_3","8_3","9_3","0_4","1_4","2_4","3_4","4_4","5_4","6_4","7_4","2_5","3_5","4_5","5_5"]};

export const CLIFF_SPAN = 8;
export const CLIFF_VARIANTS = 8;

import type { Round2Art } from "../arena-atlas.ts";

export const ARENA_ROUND2: Round2Art = {"flat":["moss_carpet","root_swale","fern_rosette","brook_pebbles","sedge","spring_rim","lichen_veils","leaf_litter","frayed_rushes","bank_shingle","low_driftwood"],"flatStride":12,"shadow":[-0.59,0.74,1.83],"air":"mist","airTint":"139,179,156","mistBand":[0.44,0.85,0.19]};

export const ARENA_BACKGROUND = "rgb(46,74,61)";

export const ARENA_AIR = "mist";
